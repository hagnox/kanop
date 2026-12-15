// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main } from '../src/main.js';
import { nodeRuntime } from '../src/runtime.js';

const url = process.env['KANOP_CLI_IT_URL'];
const token = process.env['KANOP_CLI_IT_TOKEN'];
const adminUsername = process.env['KANOP_CLI_IT_ADMIN_USERNAME'];
const adminPassword = process.env['KANOP_CLI_IT_ADMIN_PASSWORD'];
const newUser = process.env['KANOP_CLI_IT_NEW_USER'];
const dir = mkdtempSync(join(tmpdir(), 'kanop-cli-it-'));

/** With `token` the run uses KANOP_URL / KANOP_TOKEN; without, the profiles saved in the temp config. */
function capture(options: { token?: string; stdin?: string } = { token }) {
  let out = '';
  let err = '';
  const rt = {
    ...nodeRuntime(),
    env: {
      ...process.env,
      KANOP_URL: options.token ? url : undefined,
      KANOP_TOKEN: options.token,
      KANOP_PROFILE: undefined,
      KANOP_PROJECT: undefined,
      KANOP_CONFIG_DIR: join(dir, 'config'),
      KANOP_CACHE_DIR: join(dir, 'cache'),
    },
    stdout: (chunk: string) => {
      out += chunk;
    },
    stderr: (chunk: string) => {
      err += chunk;
    },
    stdoutIsTTY: false,
    stdinIsTTY: false,
    readStdin: async () => options.stdin ?? '',
  };
  return { rt, out: () => out, err: () => err };
}

/** Opt-in: KANOP_CLI_IT_URL and KANOP_CLI_IT_TOKEN (a personal access token with kanop.mcp) of a running server. */
describe.skipIf(!url || !token)('against a running Kanop server', () => {
  it('lists the tools and the projects of the token owner', async () => {
    const tools = capture();
    expect(await main(tools.rt, ['tools'])).toBe(0);
    expect(tools.out()).toContain('list_projects\t');

    const projects = capture();
    expect(await main(projects.rt, ['project', 'list', '--json'])).toBe(0);
    const list = JSON.parse(projects.out()) as { pkey: string }[];
    expect(Array.isArray(list)).toBe(true);

    if (list[0]) {
      const byKey = capture();
      expect(await main(byKey.rt, ['story', 'list', '--project', list[0].pkey, '-q'])).toBe(0);
    }
  });

  it('reports a tool error with exit code 1', async () => {
    const missing = capture();
    expect(await main(missing.rt, ['project', 'get', '--project', '999999999'])).toBe(1);
    expect(missing.err()).toMatch(/^[A-Z_]+(: .*)?\n$/);
  });

  it('creates a story template from --tasks JSON and applies it to stories', async () => {
    const json = async <T>(argv: string[]): Promise<T> => {
      const run = capture();
      expect(await main(run.rt, [...argv, '--json']), run.err()).toBe(0);
      return JSON.parse(run.out()) as T;
    };
    type Task = { name: string; estimation: number | null; color: string | null };
    const pkey = `T${randomBytes(4).toString('hex').toUpperCase()}`;
    await json(['project', 'create', '--pkey', pkey, '--name', `cli ${pkey}`, '--start-date', new Date().toISOString().slice(0, 10), '--private-project']);

    const malformed = capture();
    expect(await main(malformed.rt, ['story-template', 'create', '--project', pkey, '--name', 'Broken', '--tasks', 'Design,Build'])).toBe(2);
    expect(malformed.err()).toBe('USAGE: --tasks expects a JSON object or array of objects\n');

    const template = await json<{ id: number; storyType: string; tasks: Task[] }>([
      'story-template', 'create', '--project', pkey, '--name', 'Feature work', '--story-type', 'DEFECT',
      '--tasks', '{"name":"Design","estimation":2}',
      '--tasks', '[{"name":"Build","color":"#3b82f6"},{"name":"Review"}]',
    ]);
    expect(template.storyType).toBe('DEFECT');
    expect(template.tasks.map(({ name, estimation, color }) => ({ name, estimation, color }))).toEqual([
      { name: 'Design', estimation: 2, color: null },
      { name: 'Build', estimation: null, color: '#3b82f6' },
      { name: 'Review', estimation: null, color: null },
    ]);

    const story = await json<{ id: number }>(['story', 'create', '--project', pkey, '--name', 'Checkout', '--type', 'USER_STORY']);
    const apply = ['story-template', 'apply', '--project', pkey, '--story', String(story.id), '--template', String(template.id)];
    const applied = await json<{ created: Task[]; skipped: string[] }>(apply);
    expect(applied.created.map((task) => task.name)).toEqual(['Design', 'Build', 'Review']);
    expect(applied.skipped).toEqual([]);
    const tasks = await json<Task[]>(['task', 'list', '--project', pkey, '--story', String(story.id)]);
    expect(tasks.map(({ name, estimation }) => ({ name, estimation }))).toEqual([
      { name: 'Design', estimation: 2 },
      { name: 'Build', estimation: null },
      { name: 'Review', estimation: null },
    ]);
    const again = await json<{ created: Task[]; skipped: string[] }>(apply);
    expect(again).toEqual({ created: [], skipped: ['Design', 'Build', 'Review'] });

    const fromTemplate = await json<{ id: number; type: string; templateId: number }>([
      'story', 'create', '--project', pkey, '--name', 'Refund', '--template', String(template.id),
    ]);
    expect(fromTemplate).toMatchObject({ type: 'DEFECT', templateId: template.id });
    const generated = await json<Task[]>(['task', 'list', '--project', pkey, '--story', String(fromTemplate.id)]);
    expect(generated.map((task) => task.name)).toEqual(['Design', 'Build', 'Review']);
  });
});

/**
 * Opt-in as well: KANOP_CLI_IT_ADMIN_USERNAME / _PASSWORD (an administrator) and KANOP_CLI_IT_NEW_USER
 * (an account without password). Everything goes through the CLI: no browser step.
 */
describe.skipIf(!url || !adminUsername || !adminPassword || !newUser)('accounts from the command line', () => {
  const password = `It-${randomBytes(12).toString('base64url')}`;

  it('an administrator sets a password, then the user logs in with it and works', async () => {
    const admin = capture({ stdin: `${adminPassword}\n` });
    expect(await main(admin.rt, ['login', '--url', url!, '--username', adminUsername!, '--password-stdin', '--profile', 'admin']), admin.err()).toBe(0);
    expect(admin.out()).toContain(`as ${adminUsername} `);

    const set = capture({ stdin: `${password}\n` });
    expect(await main(set.rt, ['user', 'set-password', '--user', newUser!, '--password-stdin', '--profile', 'admin']), set.err()).toBe(0);
    expect(set.out()).toMatch(new RegExp(`^password set for ${newUser} \\(id \\d+\\)`));

    const wrong = capture({ stdin: 'not-the-password-at-all' });
    expect(await main(wrong.rt, ['login', '--url', url!, '--username', newUser!, '--password-stdin', '--profile', 'user'])).toBe(3);
    expect(wrong.err()).toMatch(/^BAD_CREDENTIALS: /);

    const login = capture({ stdin: `${password}\n` });
    expect(await main(login.rt, ['login', '--url', url!, '--username', newUser!, '--password-stdin', '--profile', 'user']), login.err()).toBe(0);

    const whoami = capture({});
    expect(await main(whoami.rt, ['whoami', '--profile', 'user'])).toBe(0);
    expect(whoami.out()).toContain(`user\t${newUser}\n`);

    // The same server under another name: it would answer if the stored token were sent.
    const sameServer = new URL(url!);
    sameServer.hostname = sameServer.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
    const elsewhere = capture({});
    expect(await main(elsewhere.rt, ['whoami', '--profile', 'user', '--url', sameServer.toString()])).toBe(3);
    expect(elsewhere.err()).toMatch(/^URL_MISMATCH: the token of profile user is only sent to /);

    const projects = capture({});
    expect(await main(projects.rt, ['project', 'list', '--json', '--profile', 'user'])).toBe(0);
    expect(Array.isArray(JSON.parse(projects.out()))).toBe(true);

    const output = [admin, set, wrong, login, whoami, projects].map((run) => run.out() + run.err()).join('');
    expect(output).not.toContain(password);
    expect(output).not.toContain(adminPassword!);
  });

  it('refuses set-password to a user who is not an administrator, and logout revokes the token', async () => {
    const refused = capture({ stdin: `${password}\n` });
    expect(await main(refused.rt, ['user', 'set-password', '--user', adminUsername!, '--password-stdin', '--profile', 'user'])).toBe(3);
    expect(refused.err()).toBe('FORBIDDEN: Access denied\n');

    const config = JSON.parse(readFileSync(join(dir, 'config', 'config.json'), 'utf8')) as { profiles: Record<string, { token: string }> };
    const stored = config.profiles['user']!.token;
    const logout = capture({});
    expect(await main(logout.rt, ['logout', '--profile', 'user']), logout.err()).toBe(0);
    expect(logout.out()).toBe('logged out (profile user); the token is revoked on the server\n');
    const reused = capture({ token: stored });
    expect(await main(reused.rt, ['whoami'])).toBe(3);
    expect(reused.err()).toMatch(/^UNAUTHORIZED: /);
  });
});
