// SPDX-License-Identifier: AGPL-3.0-only
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { configFile, saveConfig } from '../src/config.js';
import { main } from '../src/main.js';
import { fakeServer, json, testRuntime, type TestRuntime } from './fixtures.js';

const REVOKE = 'revoke_current_token';

function storedLogin(fetchFn: typeof fetch, options: Parameters<typeof testRuntime>[1] = {}): TestRuntime {
  const rt = testRuntime(fetchFn, options);
  delete rt.env['KANOP_URL'];
  delete rt.env['KANOP_TOKEN'];
  return rt;
}

describe('plain http', () => {
  const REMOTE = ['http://kanop.example', 'http://128.0.0.1', 'http://localhost.evil.example', 'http://127.0.0.1.nip.io',
    'http://0.0.0.0:8080', 'http://[::ffff:127.0.0.1]', 'http://[::2]'];

  it.each(REMOTE)('is refused for %s before anything is sent', async (url) => {
    const server = fakeServer({ list_stories: () => json([]) });
    const rt = testRuntime(server.fetch);
    rt.env['KANOP_URL'] = url;
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(3);
    expect(rt.err()).toMatch(/^PLAIN_HTTP: refusing to send credentials over plain http to [^ ]+; use https, or set KANOP_INSECURE_HTTP=1 to allow it\n$/);
    expect(server.requests).toEqual([]);
  });

  it.each([['whoami'], ['tools'], ['help'], ['use', 'KAN'], ['story', 'list', '--project', '1', '--url', 'http://kanop.example']])(
    'is refused for kanop %s', async (...argv) => {
      const server = fakeServer();
      const rt = testRuntime(server.fetch);
      rt.env['KANOP_URL'] = 'http://kanop.example';
      expect(await main(rt, argv)).toBe(3);
      expect(rt.err()).toMatch(/^PLAIN_HTTP: /);
      expect(server.requests).toEqual([]);
    });

  it('is refused for a login with a token or a password and for set-password, nothing sent or stored', async () => {
    const seen: string[] = [];
    const fetchFn = (async (input: string | URL | Request) => {
      seen.push(String(input));
      return new Response('', { status: 500 });
    }) as typeof fetch;
    const rt = storedLogin(fetchFn, { readStdin: async () => 'a-secret-value\n' });
    expect(await main(rt, ['login', '--url', 'http://kanop.example', '--token-stdin'])).toBe(3);
    expect(await main(rt, ['login', '--url', 'http://kanop.example', '--username', 'alice', '--password-stdin'])).toBe(3);
    rt.env['KANOP_URL'] = 'http://kanop.example';
    rt.env['KANOP_TOKEN'] = 'env-token';
    expect(await main(rt, ['user', 'set-password', '--user', '7', '--password-stdin'])).toBe(3);
    expect(rt.err().trimEnd().split('\n').every((line) => line.startsWith('PLAIN_HTTP: '))).toBe(true);
    expect(seen).toEqual([]);
    expect(existsSync(configFile(rt))).toBe(false);
  });

  it('refuses a stored profile on a remote plain http server', async () => {
    const server = fakeServer();
    const rt = storedLogin(server.fetch);
    await saveConfig(rt, { url: 'http://kanop.example', token: 'stored' });
    expect(await main(rt, ['whoami'])).toBe(3);
    expect(rt.err()).toMatch(/^PLAIN_HTTP: /);
    expect(server.requests).toEqual([]);
  });

  it.each(['http://localhost:8282', 'http://LOCALHOST', 'http://127.0.0.1:8080', 'http://127.8.9.10', 'http://[::1]:8080', 'https://kanop.example'])(
    'is allowed for loopback and https: %s', async (url) => {
      const server = fakeServer({ list_stories: () => json([]) });
      const rt = testRuntime(server.fetch);
      rt.env['KANOP_URL'] = url;
      expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(0);
      expect(rt.err()).toBe('');
      expect(server.toolCalls()).toHaveLength(1);
    });

  it('is allowed with KANOP_INSECURE_HTTP=1 only', async () => {
    const server = fakeServer({ list_stories: () => json([]) });
    const rt = testRuntime(server.fetch);
    rt.env['KANOP_URL'] = 'http://kanop.example';
    rt.env['KANOP_INSECURE_HTTP'] = 'true';
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(3);
    rt.env['KANOP_INSECURE_HTTP'] = '1';
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(0);
    expect(server.toolCalls()).toHaveLength(1);
  });
});

describe('redirects', () => {
  function redirecting(status: number, onlyPath?: string) {
    const seen: Array<{ url: string; redirect: RequestRedirect | undefined }> = [];
    const mcp = fakeServer({ list_stories: () => json([]) });
    const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(input), redirect: init?.redirect });
      const path = new URL(String(input)).pathname;
      if (onlyPath === undefined || path === onlyPath) {
        return new Response(null, { status, headers: { Location: `https://elsewhere.example${path}?x=1` } });
      }
      if (path === '/api/v1/auth/config') {
        const response = Response.json({});
        response.headers.append('set-cookie', '__Host-XSRF-TOKEN=c; Path=/; Secure');
        return response;
      }
      return mcp.fetch(input, init);
    }) as typeof fetch;
    return { fetch: fetchFn, seen };
  }

  it.each([307, 308, 301, 302])('%s on a tool call is an error and is not followed', async (status) => {
    const server = redirecting(status);
    const rt = testRuntime(server.fetch);
    rt.env['KANOP_URL'] = 'https://kanop.test';
    expect(await main(rt, ['call', 'list_stories', '--projectId', '1', '--refresh'])).toBe(4);
    expect(rt.err()).toBe(`REDIRECT_REFUSED: the server answered ${status} redirecting to https://elsewhere.example; nothing is sent there. Use that address with --url or kanop login\n`);
    expect(server.seen.map((s) => s.url)).toEqual(['https://kanop.test/mcp']);
    expect(server.seen.every((s) => s.redirect === 'manual')).toBe(true);
  });

  it('is refused on a REST call with the token and on the password login', async () => {
    const rest = redirecting(307);
    const admin = testRuntime(rest.fetch, { readStdin: async () => 'a-new-password\n' });
    admin.env['KANOP_URL'] = 'https://kanop.test';
    expect(await main(admin, ['user', 'set-password', '--user', '7', '--password-stdin'])).toBe(4);
    expect(admin.err()).toMatch(/^REDIRECT_REFUSED: the server answered 307/);
    expect(rest.seen).toHaveLength(1);

    const login = redirecting(308, '/api/v1/auth/login');
    const rt = storedLogin(login.fetch, { readStdin: async () => 'pw\n' });
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--username', 'alice', '--password-stdin'])).toBe(4);
    expect(rt.err()).toMatch(/^REDIRECT_REFUSED: the server answered 308/);
    expect(login.seen.map((s) => new URL(s.url).host)).not.toContain('elsewhere.example');
    expect(existsSync(configFile(rt))).toBe(false);
  });
});

describe('logout and re-login revoke the stored token', () => {
  it('revokes the stored token on its own server before forgetting it', async () => {
    const server = fakeServer({ [REVOKE]: () => json({ done: true }) });
    const rt = storedLogin(server.fetch);
    await saveConfig(rt, { url: 'https://kanop.test', token: 'stored-token' });
    rt.env['KANOP_URL'] = 'https://other.test';
    rt.env['KANOP_TOKEN'] = 'env-token';
    expect(await main(rt, ['logout'])).toBe(0);
    expect(server.toolCalls()).toEqual([
      { method: 'tools/call', params: { name: REVOKE, arguments: {} }, authorization: 'Bearer stored-token' },
    ]);
    expect(server.requests.map((r) => r.url)).toEqual(['https://kanop.test/mcp']);
    expect(rt.out()).toBe('logged out; the token is revoked on the server\n');
    expect(rt.err()).toBe('');
    expect(existsSync(configFile(rt))).toBe(false);
  });

  it('says nothing more when the server already refuses the token', async () => {
    const server = fakeServer();
    server.failWith(401);
    const rt = storedLogin(server.fetch);
    await saveConfig(rt, { url: 'https://kanop.test', token: 'stored-token' });
    expect(await main(rt, ['logout'])).toBe(0);
    expect(rt.out()).toBe('logged out; the token was no longer valid\n');
    expect(rt.err()).toBe('');
  });

  it.each([
    ['an older server without the tool', (s: ReturnType<typeof fakeServer>) => s, 'MCP_ERROR: Unknown tool: revoke_current_token'],
    ['an unreachable server', (s: ReturnType<typeof fakeServer>) => {
      s.goOffline();
      return s;
    }, 'NETWORK_ERROR: cannot reach kanop.test (ECONNREFUSED)'],
  ])('still forgets the token, with a warning, on %s', async (_, setUp, reason) => {
    const server = setUp(fakeServer());
    const rt = storedLogin(server.fetch);
    await saveConfig(rt, { url: 'https://kanop.test', token: 'stored-token', project: 'KAN' });
    expect(await main(rt, ['logout', '--profile', 'default'])).toBe(0);
    expect(rt.err()).toBe(`WARNING: the token was not revoked on the server (${reason}); revoke it in Settings > My account > Access tokens\n`);
    expect(rt.out()).toBe('logged out\n');
    expect(existsSync(configFile(rt))).toBe(false);
  });

  it('never sends the token over remote plain http to revoke it', async () => {
    const server = fakeServer({ [REVOKE]: () => json({ done: true }) });
    const rt = storedLogin(server.fetch);
    await saveConfig(rt, { url: 'http://kanop.example', token: 'stored-token' });
    expect(await main(rt, ['logout'])).toBe(0);
    expect(server.requests).toEqual([]);
    expect(rt.err()).toMatch(/^WARNING: the token was not revoked on the server \(PLAIN_HTTP: /);
    expect(existsSync(configFile(rt))).toBe(false);
  });

  it('does nothing on the server when the profile holds no token', async () => {
    const server = fakeServer();
    const rt = storedLogin(server.fetch);
    await saveConfig(rt, { url: 'https://kanop.test', project: 'KAN' });
    expect(await main(rt, ['logout'])).toBe(0);
    expect(server.requests).toEqual([]);
    expect(rt.out()).toBe('logged out\n');
  });

  it('revokes the previous token of the profile once the new one is stored, never the new one', async () => {
    const server = fakeServer({ [REVOKE]: () => json({ done: true }) });
    let stdin = 'first-token';
    const rt = storedLogin(server.fetch, { readStdin: async () => stdin });
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin', '--profile', 'dev1'])).toBe(0);
    expect(server.toolCalls()).toEqual([]);

    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin', '--profile', 'dev1'])).toBe(0);
    expect(server.toolCalls()).toEqual([]);

    stdin = 'second-token';
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin', '--profile', 'dev1'])).toBe(0);
    expect(server.toolCalls().map((c) => [c.params['name'], c.authorization])).toEqual([[REVOKE, 'Bearer first-token']]);
    expect(rt.out()).toContain('; the previous token is revoked');
    expect(JSON.parse(readFileSync(configFile(rt), 'utf8'))).toEqual({
      profiles: { dev1: { url: 'https://kanop.test', token: 'second-token' } },
    });
  });

  it('keeps the previous token when the new login fails', async () => {
    const server = fakeServer({ [REVOKE]: () => json({ done: true }) });
    const rt = storedLogin(server.fetch, { readStdin: async () => 'new-token' });
    await saveConfig(rt, { url: 'https://kanop.test', token: 'old-token' });
    server.failWith(401);
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin'])).toBe(3);
    expect(server.toolCalls()).toEqual([]);
    expect(JSON.parse(readFileSync(configFile(rt), 'utf8'))).toEqual({ url: 'https://kanop.test', token: 'old-token' });
  });
});

describe('config file', () => {
  const corrupted: Array<[string, string]> = [
    ['not JSON', '{"url": "https://kanop.test", "tok'],
    ['not an object', '[1, 2]'],
    ['a field of the wrong type', '{"url": "https://kanop.test", "token": 42}'],
    ['profiles of the wrong type', '{"url": "https://kanop.test", "token": "t", "profiles": ["dev1"]}'],
    ['a profile of the wrong type', '{"profiles": {"dev1": "t"}}'],
  ];

  it.each(corrupted)('is reported and never overwritten when it holds %s', async (_, content) => {
    const server = fakeServer({ [REVOKE]: () => json({ done: true }) });
    const rt = storedLogin(server.fetch, { readStdin: async () => 'new-token' });
    mkdirSync(dirname(configFile(rt)), { recursive: true });
    writeFileSync(configFile(rt), content);
    for (const argv of [['login', '--url', 'https://kanop.test', '--token-stdin'], ['use', '--clear'], ['logout'], ['whoami'], ['profiles']]) {
      expect(await main(rt, argv), argv.join(' ')).toBe(2);
    }
    expect(rt.err().trimEnd().split('\n')).toEqual(Array(5).fill(`CONFIG_ERROR: unreadable config file ${configFile(rt)}; fix or remove it`));
    expect(readFileSync(configFile(rt), 'utf8')).toBe(content);
    expect(server.toolCalls()).toEqual([]);
  });

  it('is reported, not taken as missing, when it cannot be read', async () => {
    const rt = storedLogin(fakeServer().fetch, { readStdin: async () => 'new-token' });
    mkdirSync(configFile(rt), { recursive: true });
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin'])).toBe(2);
    expect(rt.err()).toMatch(/^CONFIG_ERROR: cannot read config file .+config\.json \(EISDIR\)\n$/);
  });

  it('starts empty only when there is no file yet', async () => {
    const rt = storedLogin(fakeServer().fetch, { readStdin: async () => 'new-token' });
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin'])).toBe(0);
    expect(JSON.parse(readFileSync(configFile(rt), 'utf8'))).toEqual({ url: 'https://kanop.test', token: 'new-token' });
  });

  it('is written through a temporary file in the same folder, none left behind', async () => {
    const rt = storedLogin(fakeServer().fetch);
    for (let i = 0; i < 5; i++) {
      await saveConfig(rt, { url: 'https://kanop.test', token: `t${i}` });
    }
    expect(readdirSync(dirname(configFile(rt)))).toEqual(['config.json']);
    expect(JSON.parse(readFileSync(configFile(rt), 'utf8'))).toEqual({ url: 'https://kanop.test', token: 't4' });
  });
});

describe('access turned off by the administrator', () => {
  const refusing = (status: number, code: string, message: string) =>
    (async () => Response.json({ code, message }, { status })) as unknown as typeof fetch;

  it('prints the refusal of personal tokens as the server words it', async () => {
    const message = 'API and command line access with personal access tokens is disabled by the administrator';
    const rt = testRuntime(refusing(403, 'PERSONAL_TOKENS_DISABLED', message));
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(3);
    expect(rt.err()).toBe(`PERSONAL_TOKENS_DISABLED: ${message}\n`);
  });

  it('prints the refusal of the MCP server as the server words it', async () => {
    const message = 'The MCP server is disabled by the administrator';
    const rt = testRuntime(refusing(404, 'MCP_SERVER_DISABLED', message));
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(1);
    expect(rt.err()).toBe(`MCP_SERVER_DISABLED: ${message}\n`);
  });
});
