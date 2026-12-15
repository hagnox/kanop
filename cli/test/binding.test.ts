// SPDX-License-Identifier: AGPL-3.0-only
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main } from '../src/main.js';
import { fileReadRefusal } from '../src/params.js';
import { fakeServer, json, testRuntime } from './fixtures.js';

const HOME = 'http://localhost:8282';
const OTHER = 'https://evil.example';

/** Logged in on HOME with a stored token, neither KANOP_URL nor KANOP_TOKEN set; requests recorded from here on. */
async function loggedIn(profile?: string) {
  const server = fakeServer({ list_stories: () => json([]) });
  const rt = testRuntime(server.fetch, { readStdin: async () => 'stored-token' });
  delete rt.env['KANOP_URL'];
  delete rt.env['KANOP_TOKEN'];
  expect(await main(rt, ['login', '--url', HOME, '--token-stdin', ...(profile ? ['--profile', profile] : [])])).toBe(0);
  server.requests.length = 0;
  return { server, rt };
}

const seen = (server: ReturnType<typeof fakeServer>) =>
  server.requests.map((request) => `${new URL(request.url).origin} ${request.authorization}`);

const mismatch = (profile: string, url: string, source: string) =>
  `URL_MISMATCH: the token of profile ${profile} is only sent to ${HOME}, not to ${url} (from ${source}); `
  + `log in there with kanop login --url ${url} --profile <name>, or set KANOP_TOKEN for it\n`;

const COMMANDS = [
  'whoami',
  'tools',
  'help',
  'help --compact',
  'schema list_stories',
  'story list --project 3',
  'call list_stories --project-id 3',
  'use KAN',
  'user set-password --user bob --password-stdin',
];

describe('a stored token goes only to the URL of its profile', () => {
  it.each(COMMANDS.flatMap((command) => [[command, '--url'], [command, 'KANOP_URL']]))(
    '%s with another server in %s fails without any request',
    async (command, source) => {
      const { server, rt } = await loggedIn();
      const argv = command.split(' ');
      if (source === '--url') {
        argv.push('--url', OTHER);
      } else {
        rt.env['KANOP_URL'] = OTHER;
      }
      expect(await main(rt, argv)).toBe(3);
      expect(rt.err()).toBe(mismatch('default', OTHER, source));
      expect(server.requests).toEqual([]);
    },
  );

  it('names the selected profile', async () => {
    const { server, rt } = await loggedIn('po');
    rt.env['KANOP_URL'] = OTHER;
    expect(await main(rt, ['whoami', '--profile', 'po'])).toBe(3);
    expect(rt.err()).toBe(mismatch('po', OTHER, 'KANOP_URL'));
    expect(server.requests).toEqual([]);
  });

  it.each(['http://localhost:8283', 'https://localhost:8282', 'http://localhost:8282/other', 'http://127.0.0.1:8282', 'https://localhost:8282@evil.example'])(
    'compares scheme, host, port and path: %s is another server',
    async (url) => {
      const { server, rt } = await loggedIn();
      expect(await main(rt, ['story', 'list', '--project', '3', '--url', url])).toBe(3);
      expect(rt.err()).toMatch(/^URL_MISMATCH: /);
      expect(server.requests).toEqual([]);
    },
  );

  it('keeps the user info in the comparison: http://localhost:8282@evil.example is a remote plain http server', async () => {
    const { server, rt } = await loggedIn();
    const argv = ['story', 'list', '--project', '3', '--url', 'http://localhost:8282@evil.example'];
    expect(await main(rt, argv)).toBe(3);
    expect(rt.err()).toMatch(/^PLAIN_HTTP: refusing to send credentials over plain http to evil\.example;/);
    rt.env['KANOP_INSECURE_HTTP'] = '1';
    expect(await main(rt, argv)).toBe(3);
    expect(rt.err()).toMatch(/\nURL_MISMATCH: /);
    expect(server.requests).toEqual([]);
  });

  it('binds the token to the base path of a server under a sub-path', async () => {
    const server = fakeServer({ list_stories: () => json([]) });
    const rt = testRuntime(server.fetch, { readStdin: async () => 'stored-token' });
    delete rt.env['KANOP_URL'];
    delete rt.env['KANOP_TOKEN'];
    expect(await main(rt, ['login', '--url', `${HOME}/kanop/`, '--token-stdin'])).toBe(0);
    server.requests.length = 0;
    expect(await main(rt, ['story', 'list', '--project', '3', '--url', `${HOME}/kanop/mcp`])).toBe(0);
    expect(server.requests.map((request) => new URL(request.url).pathname)).toEqual(['/kanop/mcp']);
    server.requests.length = 0;
    expect(await main(rt, ['story', 'list', '--project', '3', '--url', HOME])).toBe(3);
    expect(rt.err()).toMatch(/URL_MISMATCH: the token of profile default is only sent to http:\/\/localhost:8282\/kanop, not to http:\/\/localhost:8282 /);
    expect(server.requests).toEqual([]);
  });

  it('accepts the profile URL written another way', async () => {
    const { server, rt } = await loggedIn();
    expect(await main(rt, ['story', 'list', '--project', '3', '--url', 'HTTP://LOCALHOST:8282/mcp/'])).toBe(0);
    rt.env['KANOP_URL'] = `${HOME}/`;
    expect(await main(rt, ['story', 'list', '--project', '3'])).toBe(0);
    expect(seen(server)).toEqual([`${HOME} Bearer stored-token`, `${HOME} Bearer stored-token`]);
  });

  it('refuses another server even when its tool list is cached', async () => {
    const { server, rt } = await loggedIn();
    rt.env['KANOP_TOKEN'] = 'env-token';
    expect(await main(rt, ['tools', '--url', OTHER])).toBe(0);
    delete rt.env['KANOP_TOKEN'];
    server.requests.length = 0;
    expect(await main(rt, ['tools', '--url', OTHER])).toBe(3);
    expect(rt.err()).toBe(mismatch('default', OTHER, '--url'));
    expect(server.requests).toEqual([]);
  });

  it('sends KANOP_TOKEN, never the stored token, to KANOP_URL or --url', async () => {
    const { server, rt } = await loggedIn();
    rt.env['KANOP_TOKEN'] = 'env-token';
    rt.env['KANOP_URL'] = OTHER;
    expect(await main(rt, ['story', 'list', '--project', '3'])).toBe(0);
    delete rt.env['KANOP_URL'];
    expect(await main(rt, ['story', 'list', '--project', '3', '--url', 'https://third.example'])).toBe(0);
    expect(seen(server)).toEqual([
      `${OTHER} Bearer env-token`,
      `${OTHER} Bearer env-token`,
      'https://third.example Bearer env-token',
      'https://third.example Bearer env-token',
    ]);
  });

  it('logs in to another server under another profile, then each profile uses its own server', async () => {
    const { server, rt } = await loggedIn();
    rt.readStdin = async () => 'other-token';
    expect(await main(rt, ['login', '--url', OTHER, '--token-stdin', '--profile', 'other'])).toBe(0);
    expect(await main(rt, ['story', 'list', '--project', '3', '--profile', 'other'])).toBe(0);
    expect(await main(rt, ['story', 'list', '--project', '3'])).toBe(0);
    expect(seen(server)).toEqual([`${OTHER} Bearer other-token`, `${OTHER} Bearer other-token`, `${HOME} Bearer stored-token`]);
  });
});

describe('credential stores are never read', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'kanop-stores-'));

  it.each([
    '.git-credentials', 'home/.GIT-CREDENTIALS', '.ssh/config', '.ssh/known_hosts', 'u/.ssh/keys/work',
    '.aws/credentials', '.aws/config', '.gnupg/private-keys-v1.d/a.key', '.gnupg/pubring.kbx', '.kube/config',
    '.docker/config.json', 'home/.Docker/Config.json', 'vault.kdbx', 'backup/Passwords.KDBX',
    '.ssh./config', '.git-credentials::$DATA', '.docker/config.json.', 'vault.kdbx ',
  ])('refuses %s, even with KANOP_ALLOW_FILE_READ=1', (path) => {
    expect(fileReadRefusal(path, cwd, false)).toMatch(/looks like a secret file/);
    expect(fileReadRefusal(path, cwd, true)).toMatch(/looks like a secret file/);
  });

  it.each([
    'config.json', 'docker/config.json', '.docker/daemon.json', '.sshd/notes.md', 'docs/ssh/setup.md', '.aws-notes.md',
    'kube/config', 'notes.kdbx.md', '.git-credentials.md',
  ])('reads %s', (path) => {
    expect(fileReadRefusal(path, cwd, false)).toBeUndefined();
  });

  it('refuses through the command line', async () => {
    const server = fakeServer({ create_story: (args) => json(args) });
    const rt = testRuntime(server.fetch, { readFile: async () => '[default]' });
    rt.env['KANOP_ALLOW_FILE_READ'] = '1';
    expect(await main(rt, ['story', 'create', '--project', '1', '--type', 'DEFECT', '--name', 'x', '--description', '@.aws/credentials'])).toBe(2);
    expect(rt.err()).toMatch(/^USAGE: --description: \.aws\/credentials looks like a secret file/);
    expect(server.toolCalls()).toEqual([]);
  });
});
