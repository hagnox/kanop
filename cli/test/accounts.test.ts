// SPDX-License-Identifier: AGPL-3.0-only
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { configFile } from '../src/config.js';
import { BUILT_IN_COMMANDS } from '../src/help.js';
import { main } from '../src/main.js';
import { fakeServer, testRuntime } from './fixtures.js';

const PASSWORD = 'correct horse battery ';
const MINTED = 'minted-pat';

interface Recorded {
  method: string;
  path: string;
  cookie: string;
  xsrf: string | null;
  authorization: string | null;
  body: string;
}

interface AccountOptions {
  login?: { status: number; code?: string; message?: string; retryAfter?: string };
  token?: { status: number; code?: string; message?: string };
  /** Raw body of a successful token creation, instead of the JSON token. */
  tokenBody?: string;
  revokeStatus?: number;
  mcpStatus?: number;
  admin?: boolean;
  users?: Array<{ id: number; username: string }>;
  /** Base path the server is served under, such as /kanop: requests outside it get 404. */
  basePath?: string;
}

const error = (status: number, code?: string, message?: string) =>
  code ? Response.json({ code, ...(message ? { message } : {}) }, { status }) : new Response('', { status });

function withCookies(response: Response, ...cookies: string[]): Response {
  for (const cookie of cookies) {
    response.headers.append('set-cookie', cookie);
  }
  return response;
}

/**
 * The browser-facing endpoints as the backend runs them: XSRF cookie on the first GET, the header must
 * echo it, the login rotates both the session and the CSRF token, token endpoints need the session.
 */
function accountServer(options: AccountOptions = {}) {
  const mcp = fakeServer();
  if (options.mcpStatus) {
    mcp.failWith(options.mcpStatus);
  }
  const requests: Recorded[] = [];
  const users = options.users ?? [{ id: 7, username: 'alice' }, { id: 8, username: 'alice2' }];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const base = options.basePath ?? '';
    const path = url.pathname.startsWith(`${base}/`) ? url.pathname.slice(base.length) : '/outside-the-base-path';
    const headers = new Headers(init?.headers);
    const method = init?.method ?? 'GET';
    const cookie = headers.get('cookie') ?? '';
    const record = {
      method, path: url.pathname, cookie, xsrf: headers.get('x-xsrf-token'),
      authorization: headers.get('authorization'), body: String(init?.body ?? ''),
    };
    if (path === '/mcp') {
      requests.push(record);
      return mcp.fetch(input, init);
    }
    requests.push(record);
    const csrfOk = (token: string) => cookie.split('; ').includes(`__Host-XSRF-TOKEN=${token}`) && headers.get('x-xsrf-token') === token;
    switch (`${method} ${path}`) {
      case 'GET /api/v1/auth/config':
        return withCookies(Response.json({ registrationEnabled: false }),
          '__Host-XSRF-TOKEN=csrf-1; Path=/; Secure', 'LEGACY=1; Path=/', 'TRACE=1; Path=/');
      case 'POST /api/v1/auth/login': {
        if (!csrfOk('csrf-1')) {
          return error(403, 'FORBIDDEN', 'Access denied');
        }
        if (options.login) {
          const refused = error(options.login.status, options.login.code, options.login.message);
          if (options.login.retryAfter) {
            refused.headers.set('Retry-After', options.login.retryAfter);
          }
          return refused;
        }
        return withCookies(Response.json({ redirectUrl: null }),
          'JSESSIONID=session-1; Path=/; HttpOnly', '__Host-XSRF-TOKEN=; Max-Age=0; Path=/; Secure', '__Host-XSRF-TOKEN=csrf-2; Path=/; Secure',
          'LEGACY=x; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/', 'TRACE=1; Max-Age=0', 'KEEP=1; Expires=Fri, 01 Jan 2100 00:00:00 GMT');
      }
      case 'POST /api/v1/me/tokens': {
        if (!cookie.includes('JSESSIONID=session-1') || !csrfOk('csrf-2')) {
          return error(403, 'FORBIDDEN', 'Access denied');
        }
        if (options.token) {
          return error(options.token.status, options.token.code, options.token.message);
        }
        if (options.tokenBody !== undefined) {
          return new Response(options.tokenBody, { status: 201 });
        }
        const body = JSON.parse(record.body) as { name: string };
        return Response.json({ id: 41, name: body.name, scopes: ['kanop.mcp', 'kanop.api'], expiresAt: '2026-12-14T00:00:00Z', token: MINTED }, { status: 201 });
      }
      case 'GET /api/v1/me/tokens':
        return Response.json([{ id: 40, name: 'old', revoked: false }, { id: 41, name: 'kanop-cli default 1970-01-01', revoked: false }]);
      case 'DELETE /api/v1/me/tokens/41':
        return options.revokeStatus ? error(options.revokeStatus) : new Response(null, { status: 204 });
      case 'POST /api/v1/auth/logout':
        return withCookies(new Response(null, { status: 204 }), 'JSESSIONID=; Max-Age=0; Path=/');
      case 'GET /api/v1/admin/users': {
        if (!options.admin) {
          return error(403, 'FORBIDDEN', 'Access denied');
        }
        const query = url.searchParams.get('query') ?? '';
        const items = users.filter((u) => u.username.includes(query.toLowerCase()));
        return Response.json({ items, total: items.length });
      }
      default: {
        const byId = /^GET \/api\/v1\/admin\/users\/(\d+)$/.exec(`${method} ${path}`);
        if (byId) {
          const user = users.find((u) => u.id === Number(byId[1]));
          if (!options.admin) {
            return error(403, 'FORBIDDEN', 'Access denied');
          }
          return user ? Response.json({ ...user, email: `${user.username}@example.test` }) : error(404, 'USER_NOT_FOUND', 'User not found');
        }
        const match = /^PUT \/api\/v1\/admin\/users\/(\d+)\/password$/.exec(`${method} ${path}`);
        if (!match) {
          return error(404);
        }
        if (!options.admin) {
          return error(403, 'FORBIDDEN', 'Access denied');
        }
        const { password } = JSON.parse(record.body) as { password: string };
        if (password.length < 12) {
          return Response.json({ code: 'VALIDATION_ERROR', message: 'Validation failed', fields: { password: 'between 12 and 128 characters' } }, { status: 400 });
        }
        return users.some((u) => u.id === Number(match[1])) ? new Response(null, { status: 204 }) : error(404, 'USER_NOT_FOUND', 'User not found');
      }
    }
  }) as typeof fetch;
  return { fetch: fetchFn, requests, paths: () => requests.map((r) => `${r.method} ${r.path}`) };
}

function loggedOutRuntime(server: { fetch: typeof fetch }, stdin = PASSWORD) {
  const rt = testRuntime(server.fetch, { readStdin: async () => `${stdin}\n` });
  delete rt.env['KANOP_URL'];
  delete rt.env['KANOP_TOKEN'];
  return rt;
}

/** Logged in through KANOP_URL / KANOP_TOKEN to a local server, so no plain http warning. */
function adminRuntime(fetchFn: typeof fetch, stdin: string) {
  const rt = testRuntime(fetchFn, { readStdin: async () => stdin });
  rt.env['KANOP_URL'] = 'http://localhost:8080';
  return rt;
}

const LOGIN = ['login', '--url', 'http://localhost:8080', '--username', 'alice', '--password-stdin'];

describe('login with a password', () => {
  it('signs in with the CSRF cookie, mints a token, stores it like --token-stdin and signs out', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(0);
    expect(server.paths()).toEqual([
      'GET /api/v1/auth/config', 'POST /api/v1/auth/login', 'POST /api/v1/me/tokens', 'POST /mcp', 'POST /api/v1/auth/logout',
    ]);
    const [, login, tokens, mcp, logout] = server.requests;
    expect(new URLSearchParams(login!.body).get('password')).toBe(PASSWORD);
    expect(new URLSearchParams(login!.body).get('username')).toBe('alice');
    expect(JSON.parse(tokens!.body)).toEqual({ name: 'kanop-cli default 1970-01-01', scopes: ['kanop.mcp', 'kanop.api'] });
    expect(mcp!.authorization).toBe(`Bearer ${MINTED}`);
    expect(logout!.cookie).toContain('JSESSIONID=session-1');
    expect(logout!.xsrf).toBe('csrf-2');
    expect(rt.out()).toMatch(/^logged in to http:\/\/localhost:8080 as alice \(12 tools\); token "kanop-cli default 1970-01-01" expires 2026-12-14; config /);
    expect(JSON.parse(await readFile(configFile(rt), 'utf8'))).toEqual({ url: 'http://localhost:8080', token: MINTED });
    expect(rt.err()).toBe('');
  });

  it('signs in to a server under a base path, every request below it', async () => {
    const server = accountServer({ basePath: '/kanop' });
    const rt = loggedOutRuntime(server);
    expect(await main(rt, ['login', '--url', 'http://localhost:8080/kanop/', '--username', 'alice', '--password-stdin'])).toBe(0);
    expect(server.paths()).toEqual([
      'GET /kanop/api/v1/auth/config', 'POST /kanop/api/v1/auth/login', 'POST /kanop/api/v1/me/tokens', 'POST /kanop/mcp',
      'POST /kanop/api/v1/auth/logout',
    ]);
    expect(JSON.parse(await readFile(configFile(rt), 'utf8'))).toEqual({ url: 'http://localhost:8080/kanop', token: MINTED });
    expect(rt.err()).toBe('');
  });

  it('never prints or stores the password and never prints the token', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    await main(rt, [...LOGIN, '--profile', 'po']);
    const config = await readFile(configFile(rt), 'utf8');
    expect(config).not.toContain(PASSWORD.trim());
    expect(rt.out() + rt.err()).not.toContain(PASSWORD.trim());
    expect(rt.out() + rt.err()).not.toContain(MINTED);
  });

  it('stores the token in the selected profile, with the token name and expiry given', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    expect(await main(rt, [...LOGIN, '--profile', 'dev1', '--token-name', 'tracking', '--expires-in-days', '90'])).toBe(0);
    expect(JSON.parse(server.requests[2]!.body)).toEqual({ name: 'tracking', expiresInDays: 90, scopes: ['kanop.mcp', 'kanop.api'] });
    expect(rt.out()).toContain('(profile dev1)');
    expect(JSON.parse(await readFile(configFile(rt), 'utf8'))).toEqual({
      profiles: { dev1: { url: 'http://localhost:8080', token: MINTED } },
    });
  });

  it.each([
    [{ status: 401, code: 'BAD_CREDENTIALS', message: 'Invalid credentials' }, 'BAD_CREDENTIALS: wrong username or password, or the account has no password (SSO only or never set)'],
    [{ status: 401, code: 'ACCOUNT_DISABLED', message: 'Account disabled' }, 'ACCOUNT_DISABLED: the account is disabled; an administrator can enable it'],
    [{ status: 429, code: 'RATE_LIMITED', message: 'Too many failed sign-ins, try again later', retryAfter: '60' }, 'RATE_LIMITED: too many failed sign-ins; try again in 60 s. Tokens already issued keep working'],
    [{ status: 429, code: 'RATE_LIMITED', message: 'Too many failed sign-ins, try again later' }, 'RATE_LIMITED: too many failed sign-ins; try again later. Tokens already issued keep working'],
  ])('reports a refused sign-in as one line with exit 3 (%o)', async (login, line) => {
    const server = accountServer({ login });
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(3);
    expect(rt.err()).toBe(`${line}\n`);
    expect(server.paths()).not.toContain('POST /api/v1/me/tokens');
    await expect(readFile(configFile(rt), 'utf8')).rejects.toThrow();
  });

  it('reports a refused token creation and still signs out', async () => {
    const server = accountServer({ token: { status: 409, code: 'TOKEN_LIMIT_REACHED', message: 'At most 20 active tokens are allowed' } });
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(1);
    expect(rt.err()).toBe('TOKEN_LIMIT_REACHED: At most 20 active tokens are allowed\n');
    expect(server.paths().at(-1)).toBe('POST /api/v1/auth/logout');
  });

  it('revokes the new token when it does not work on the MCP endpoint', async () => {
    const server = accountServer({ mcpStatus: 403 });
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(3);
    expect(server.paths().slice(-2)).toEqual(['DELETE /api/v1/me/tokens/41', 'POST /api/v1/auth/logout']);
    await expect(readFile(configFile(rt), 'utf8')).rejects.toThrow();
  });

  it('exits 4 when the server cannot be reached', async () => {
    const offline = (async () => {
      throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    }) as typeof fetch;
    const rt = loggedOutRuntime({ fetch: offline });
    expect(await main(rt, LOGIN)).toBe(4);
    expect(rt.err()).toBe('NETWORK_ERROR: cannot reach localhost:8080 (ECONNREFUSED)\n');
  });

  it('reads the password from piped stdin only', async () => {
    const server = accountServer();
    const tty = testRuntime(server.fetch, { stdinIsTTY: true });
    expect(await main(tty, LOGIN)).toBe(2);
    expect(tty.err()).toMatch(/^USAGE: pipe the password: /);
    const empty = loggedOutRuntime(server, '');
    expect(await main(empty, LOGIN)).toBe(2);
    expect(empty.err()).toBe('USAGE: empty password on stdin\n');
    const noFlag = loggedOutRuntime(server);
    expect(await main(noFlag, [...LOGIN, '--password', 'x'])).toBe(2);
    expect(noFlag.err()).toBe('USAGE: unknown flag --password for login\n');
    expect(server.requests).toHaveLength(0);
  });

  it('checks the flag combinations before reading stdin', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    expect(await main(rt, ['login', '--url', 'http://localhost:8080', '--password-stdin'])).toBe(2);
    expect(await main(rt, ['login', '--url', 'http://localhost:8080', '--token-stdin', '--username', 'alice'])).toBe(2);
    expect(await main(rt, ['login', '--url', 'http://localhost:8080', '--token-stdin', '--password-stdin'])).toBe(2);
    expect(await main(rt, [...LOGIN, '--expires-in-days', '0'])).toBe(2);
    expect(rt.err()).toBe([
      'USAGE: missing --username',
      'USAGE: --username goes with --password-stdin',
      'USAGE: pass the token or the password on stdin: kanop login --url <url> --token-stdin, or kanop login --url <url> --username <u> --password-stdin',
      'USAGE: --expires-in-days must be a whole number of days, at least 1',
      '',
    ].join('\n'));
    expect(server.requests).toHaveLength(0);
  });

  it('keeps the cookies the login rotates and drops the ones it deletes or expires', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(0);
    const [, login, tokens] = server.requests;
    expect(login!.cookie).toBe('__Host-XSRF-TOKEN=csrf-1; LEGACY=1; TRACE=1');
    expect(login!.xsrf).toBe('csrf-1');
    expect(tokens!.cookie).toBe('JSESSIONID=session-1; __Host-XSRF-TOKEN=csrf-2; KEEP=1');
    expect(tokens!.xsrf).toBe('csrf-2');
  });

  it('strips a leading BOM from the password', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server, `﻿${PASSWORD}`);
    expect(await main(rt, LOGIN)).toBe(0);
    expect(new URLSearchParams(server.requests[1]!.body).get('password')).toBe(PASSWORD);
  });

  it('revokes a token whose answer cannot be read and still signs out', async () => {
    const server = accountServer({ tokenBody: 'not json' });
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(4);
    expect(rt.err()).toBe('NETWORK_ERROR: unexpected answer when creating the token; it was revoked\n');
    expect(server.paths().slice(2)).toEqual([
      'POST /api/v1/me/tokens', 'GET /api/v1/me/tokens', 'DELETE /api/v1/me/tokens/41', 'POST /api/v1/auth/logout',
    ]);
    await expect(readFile(configFile(rt), 'utf8')).rejects.toThrow();

    const noToken = accountServer({ tokenBody: '{"id":41,"name":"x"}' });
    const partial = loggedOutRuntime(noToken);
    expect(await main(partial, LOGIN)).toBe(4);
    expect(noToken.paths().slice(3)).toEqual(['DELETE /api/v1/me/tokens/41', 'POST /api/v1/auth/logout']);
  });

  it('revokes the token when the login cannot be saved', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    const blocker = join(rt.dir, 'not-a-directory');
    writeFileSync(blocker, '');
    rt.env['KANOP_CACHE_DIR'] = blocker;
    expect(await main(rt, LOGIN)).toBe(1);
    expect(rt.err()).toMatch(/^INTERNAL_ERROR: /);
    expect(server.paths().slice(-2)).toEqual(['DELETE /api/v1/me/tokens/41', 'POST /api/v1/auth/logout']);
  });

  it('warns with the token name when the revocation fails', async () => {
    const server = accountServer({ mcpStatus: 403, revokeStatus: 500 });
    const rt = loggedOutRuntime(server);
    expect(await main(rt, LOGIN)).toBe(3);
    expect(rt.err()).toBe([
      'WARNING: could not revoke the new token "kanop-cli default 1970-01-01" (id 41); revoke it in Settings > My account > Access tokens',
      'FORBIDDEN: token lacks the kanop.mcp scope',
      '',
    ].join('\n'));
    expect(server.paths().at(-1)).toBe('POST /api/v1/auth/logout');
  });

  it('leaks neither the password nor the token with KANOP_DEBUG=1', async () => {
    const server = accountServer({ admin: true });
    const rt = loggedOutRuntime(server);
    rt.env['KANOP_DEBUG'] = '1';
    expect(await main(rt, LOGIN)).toBe(0);
    expect(await main(rt, ['user', 'set-password', '--user', 'alice', '--password-stdin'])).toBe(0);
    expect(await main(rt, ['help'])).toBe(0);
    const output = rt.out() + rt.err();
    expect(output).not.toContain(PASSWORD.trim());
    expect(output).not.toContain(MINTED);
  });

  it('warns before sending the password over plain http to a remote host allowed with KANOP_INSECURE_HTTP', async () => {
    const server = accountServer();
    const rt = loggedOutRuntime(server);
    rt.env['KANOP_INSECURE_HTTP'] = '1';
    expect(await main(rt, ['login', '--url', 'http://kanop.example', '--username', 'alice', '--password-stdin'])).toBe(0);
    expect(rt.err()).toBe('WARNING: the password is sent over plain http\n');
  });
});

describe('user set-password', () => {
  const SET = ['user', 'set-password', '--user', 'alice', '--password-stdin'];

  it('resolves the username and sets the password with the profile token', async () => {
    const server = accountServer({ admin: true });
    const rt = adminRuntime(server.fetch, `${PASSWORD}\n`);
    expect(await main(rt, SET)).toBe(0);
    expect(server.paths()).toEqual(['GET /api/v1/admin/users', 'PUT /api/v1/admin/users/7/password']);
    expect(server.requests.every((r) => r.authorization === 'Bearer secret-token')).toBe(true);
    expect(JSON.parse(server.requests[1]!.body)).toEqual({ password: PASSWORD });
    expect(rt.out()).toBe('password set for alice (id 7); their access tokens and browser sessions are revoked\n');
    expect(rt.out() + rt.err()).not.toContain(PASSWORD.trim());
  });

  it('reads a numeric id back and shows whose password changed', async () => {
    const server = accountServer({ admin: true });
    const rt = adminRuntime(server.fetch, PASSWORD);
    expect(await main(rt, ['user', 'set-password', '--user', '8', '--password-stdin'])).toBe(0);
    expect(server.paths()).toEqual(['GET /api/v1/admin/users/8', 'PUT /api/v1/admin/users/8/password']);
    expect(rt.out()).toBe('password set for alice2 (id 8); their access tokens and browser sessions are revoked\n');
  });

  it('matches the stored username exactly, whatever the case typed', async () => {
    const server = accountServer({ admin: true });
    const near = adminRuntime(server.fetch, PASSWORD);
    expect(await main(near, ['user', 'set-password', '--user', 'ali', '--password-stdin'])).toBe(1);
    expect(near.err()).toBe('USER_NOT_FOUND: no user named ali\n');
    const cased = adminRuntime(server.fetch, PASSWORD);
    expect(await main(cased, ['user', 'set-password', '--user', 'Alice', '--password-stdin'])).toBe(0);
    expect(server.paths()).toContain('PUT /api/v1/admin/users/7/password');
  });

  it('refuses a username several users answer to', async () => {
    const server = accountServer({ admin: true, users: [{ id: 7, username: 'alice' }, { id: 9, username: 'alice' }] });
    const rt = adminRuntime(server.fetch, PASSWORD);
    expect(await main(rt, ['user', 'set-password', '--user', 'alice', '--password-stdin'])).toBe(2);
    expect(rt.err()).toBe('AMBIGUOUS_USER: 2 users named alice (ids 7, 9); pass the id\n');
    expect(server.paths()).toEqual(['GET /api/v1/admin/users']);
  });

  it('warns that the token and the password go over plain http to a remote host allowed with KANOP_INSECURE_HTTP', async () => {
    const server = accountServer({ admin: true });
    const rt = testRuntime(server.fetch, { readStdin: async () => PASSWORD });
    rt.env['KANOP_URL'] = 'http://kanop.test';
    rt.env['KANOP_INSECURE_HTTP'] = '1';
    expect(await main(rt, ['user', 'set-password', '--user', '7', '--password-stdin'])).toBe(0);
    expect(rt.err()).toBe('WARNING: the token and the password are sent over plain http\n');
  });

  it('gives the backend 403 to a non-administrator as one line', async () => {
    const server = accountServer({ admin: false });
    const rt = adminRuntime(server.fetch, PASSWORD);
    expect(await main(rt, SET)).toBe(3);
    expect(rt.err()).toBe('FORBIDDEN: Access denied\n');
  });

  it('reports an unknown user', async () => {
    const server = accountServer({ admin: true });
    const byName = adminRuntime(server.fetch, PASSWORD);
    expect(await main(byName, ['user', 'set-password', '--user', 'bob', '--password-stdin'])).toBe(1);
    expect(byName.err()).toBe('USER_NOT_FOUND: no user named bob\n');
    const byId = adminRuntime(server.fetch, PASSWORD);
    expect(await main(byId, ['user', 'set-password', '--user', '99', '--password-stdin'])).toBe(1);
    expect(byId.err()).toBe('USER_NOT_FOUND: User not found\n');
    expect(server.paths()).not.toContain('PUT /api/v1/admin/users/99/password');
  });

  it('shows the validation message of a refused password', async () => {
    const server = accountServer({ admin: true });
    const rt = adminRuntime(server.fetch, 'short');
    expect(await main(rt, SET)).toBe(2);
    expect(rt.err()).toBe('VALIDATION_ERROR: Validation failed (password: between 12 and 128 characters)\n');
  });

  it('explains a token refused by the API', async () => {
    const server = accountServer();
    const refused = (async () => new Response('', { status: 401 })) as typeof fetch;
    const rt = adminRuntime(refused, PASSWORD);
    expect(await main(rt, SET)).toBe(3);
    expect(rt.err()).toBe('UNAUTHORIZED: token rejected (invalid, expired, revoked or without the kanop.api scope); run kanop login\n');
    expect(server.requests).toHaveLength(0);
  });

  it('needs --user and a piped password', async () => {
    const server = accountServer({ admin: true });
    const rt = adminRuntime(server.fetch, PASSWORD);
    expect(await main(rt, ['user', 'set-password', '--password-stdin'])).toBe(2);
    expect(await main(rt, ['user', 'set-password', '--user', 'alice'])).toBe(2);
    const tty = testRuntime(server.fetch, { stdinIsTTY: true });
    expect(await main(tty, SET)).toBe(2);
    expect(tty.err()).toMatch(/^USAGE: pipe the password: /);
    const empty = adminRuntime(server.fetch, '\r\n');
    expect(await main(empty, SET)).toBe(2);
    expect(empty.err()).toBe('USAGE: empty password on stdin\n');
    expect(server.requests).toHaveLength(0);
  });

  it('is listed in the help and shadows a generated command with the same name', async () => {
    const server = fakeServer(undefined, [{ name: 'set_user_password', inputSchema: { type: 'object', properties: {} } }]);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['help', '--compact'])).toBe(0);
    expect(rt.out()).toContain('\nuser set-password --user S --password-stdin');
    expect(rt.out().match(/user set-password/g)).toHaveLength(2);
    expect(await main(rt, ['help'])).toBe(0);
    expect(rt.out()).toContain('  user set-password              Set the password of a user');
  });

  it.each([...BUILT_IN_COMMANDS])('dispatches the help entry %s to its built-in command', async (label) => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, label.split(' '))).toBe(2);
    expect(rt.err()).not.toMatch(/unknown command|<verb>/);
    expect(server.calls).toHaveLength(0);
  });
});
