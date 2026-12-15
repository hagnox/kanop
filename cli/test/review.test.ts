// SPDX-License-Identifier: AGPL-3.0-only
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cacheDir } from '../src/config.js';
import { main } from '../src/main.js';
import { McpClient } from '../src/mcp.js';
import { resultData } from '../src/output.js';
import { fileReadRefusal, fileWriteRefusal, isLocalPath, staysInside } from '../src/params.js';
import { nodeRuntime } from '../src/runtime.js';
import { TOOLS, fakeServer, json, testRuntime } from './fixtures.js';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const projectHandlers = {
  list_projects: () => json([{ id: 5, pkey: 'PAY' }]),
  list_stories: () => json([]),
};

describe('secrets on disk', () => {
  it('writes the token only into config.json, never into a cache file', async () => {
    const server = fakeServer(projectHandlers);
    const rt = testRuntime(server.fetch, { readStdin: async () => 'pat-on-disk' });
    delete rt.env['KANOP_URL'];
    delete rt.env['KANOP_TOKEN'];
    expect(await main(rt, ['login', '--url', 'http://localhost:8080', '--token-stdin'])).toBe(0);
    expect(await main(rt, ['story', 'list', '--project', 'PAY'])).toBe(0);
    const files = filesUnder(rt.dir);
    expect(files.some((f) => f.includes('projects-'))).toBe(true);
    const leaking = files.filter((f) => readFileSync(f, 'utf8').includes('pat-on-disk'));
    expect(leaking.map((f) => f.split(/[\\/]/).at(-1))).toEqual(['config.json']);
  });

  it('logout also removes the token-derived cache files', async () => {
    const rt = testRuntime(fakeServer(projectHandlers).fetch);
    await main(rt, ['story', 'list', '--project', 'PAY']);
    const projectFiles = () => readdirSync(cacheDir(rt)).filter((f) => f.startsWith('projects-'));
    expect(projectFiles()).toHaveLength(1);
    expect(await main(rt, ['logout'])).toBe(0);
    expect(projectFiles()).toEqual([]);
  });
});

describe('file reading', () => {
  it('accepts only relative paths inside the current directory', () => {
    expect(isLocalPath('story.md')).toBe(true);
    expect(isLocalPath('docs/a/../story.md')).toBe(true);
    expect(isLocalPath('../secret')).toBe(false);
    expect(isLocalPath('docs/../../secret')).toBe(false);
    expect(isLocalPath('/etc/passwd')).toBe(false);
    expect(isLocalPath('C:\\Users\\a\\.ssh\\id_rsa')).toBe(false);
    expect(isLocalPath('C:secret')).toBe(false);
  });

  it('refuses a symlink that leads outside the current directory', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'kanop-link-'));
    const cwd = join(root, 'work');
    mkdirSync(cwd);
    writeFileSync(join(root, 'secret.txt'), 'secret');
    writeFileSync(join(cwd, 'story.md'), 'story');
    try {
      symlinkSync(join(root, 'secret.txt'), join(cwd, 'link.md'), 'file');
    } catch {
      context.skip();
    }
    expect(staysInside('story.md', cwd)).toBe(true);
    expect(staysInside('link.md', cwd)).toBe(false);
    expect(staysInside('missing.md', cwd)).toBe(true);
  });

  /** A runtime whose file reads are recorded and answered with `content`. */
  function reading(content = 'text') {
    const server = fakeServer({ create_story: (args) => json(args) });
    const read: string[] = [];
    const rt = testRuntime(server.fetch, {
      readFile: async (path) => {
        read.push(path);
        return content;
      },
    });
    return { server, rt, read };
  }

  const describedBy = (path: string) => ['story', 'create', '--project', '1', '--type', 'DEFECT', '--name', 'x', '--description', `@${path}`];

  it('needs KANOP_ALLOW_FILE_READ=1 for other paths; no flag unlocks them', async () => {
    const { server, rt, read } = reading('outside');
    const argv = ['story', 'create', '--project', '1', '--type', 'DEFECT', '--name', '@../notes.txt'];
    expect(await main(rt, argv)).toBe(2);
    expect(rt.err()).toBe('USAGE: --name: ../notes.txt is outside the current directory; reading it needs KANOP_ALLOW_FILE_READ=1 in the environment\n');
    expect(await main(rt, [...argv, '--allow-file-read'])).toBe(2);
    expect(rt.err()).toMatch(/\nUSAGE: unknown flag --allow-file-read for story create\n$/);
    expect(read).toEqual([]);
    rt.env['KANOP_ALLOW_FILE_READ'] = '1';
    expect(await main(rt, argv)).toBe(0);
    expect(read).toEqual(['../notes.txt']);
    expect(server.toolCalls()).toHaveLength(1);
  });

  it.each([
    '.env', '.env.local', '.ENV', '.envrc', 'config/.env.production', '.git', '.git/config', 'sub/.Git/HEAD',
    '.npmrc', '.netrc', 'certs/server.pem', 'tls.key', 'id_rsa', '.ssh/id_ed25519', 'store.p12', 'cert.pfx',
    'keystore.jks', '.env.', '.npmrc::$DATA', 'id_rsa ', 'tls.KEY.',
  ])('never reads %s, even with KANOP_ALLOW_FILE_READ=1', async (path) => {
    const { server, rt, read } = reading('SECRET=1');
    const refused = `USAGE: --description: ${path} looks like a secret file (.env*, .git/, .ssh/, credential stores, keys and certificates); it is never read\n`;
    expect(await main(rt, describedBy(path))).toBe(2);
    rt.env['KANOP_ALLOW_FILE_READ'] = '1';
    expect(await main(rt, describedBy(path))).toBe(2);
    expect(rt.err()).toBe(refused.repeat(2));
    expect(read).toEqual([]);
    expect(server.toolCalls()).toEqual([]);
  });

  it.each(['story.md', 'docs/.github/notes.md', 'environment.md', '.gitignore', 'id_mapping.md', 'keys.md', 'monkey.txt'])(
    'reads %s below the current directory',
    async (path) => {
      const { server, rt, read } = reading();
      expect(await main(rt, describedBy(path))).toBe(0);
      expect(read).toEqual([path]);
      expect(server.toolCalls()[0]?.params['arguments']).toMatchObject({ description: 'text' });
    },
  );

  it('checks the name a link really leads to', (context) => {
    const cwd = mkdtempSync(join(tmpdir(), 'kanop-secret-'));
    writeFileSync(join(cwd, '.env'), 'SECRET=1');
    writeFileSync(join(cwd, 'story.md'), 'story');
    try {
      symlinkSync(join(cwd, '.env'), join(cwd, 'notes.md'), 'file');
    } catch {
      context.skip();
    }
    expect(fileReadRefusal('story.md', cwd, false)).toBeUndefined();
    expect(fileReadRefusal('notes.md', cwd, false)).toMatch(/looks like a secret file/);
    expect(fileReadRefusal('notes.md', cwd, true)).toMatch(/looks like a secret file/);
  });

  it('refuses a file larger than 1 MB', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kanop-size-'));
    const big = join(dir, 'big.md');
    const fits = join(dir, 'fits.md');
    writeFileSync(big, 'a'.repeat(1024 * 1024 + 1));
    writeFileSync(fits, 'a'.repeat(1024 * 1024));
    const server = fakeServer({ create_story: (args) => json({ id: 1, length: String(args['description']).length }) });
    const rt = testRuntime(server.fetch, { readFile: nodeRuntime().readFile });
    rt.env['KANOP_ALLOW_FILE_READ'] = '1';
    expect(await main(rt, describedBy(big))).toBe(2);
    expect(rt.err()).toBe(`USAGE: --description: ${big} is larger than 1 MB\n`);
    expect(await main(rt, [...describedBy(fits), '--json'])).toBe(0);
    expect(JSON.parse(rt.out())).toEqual({ id: 1, length: 1024 * 1024 });
  });
});

describe('binary files sent as base64', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);

  function photoRuntime() {
    const server = fakeServer({ set_my_photo: (args) => json(args) });
    const read: string[] = [];
    const rt = testRuntime(server.fetch, {
      readBytes: async (path) => {
        read.push(path);
        return PNG;
      },
    });
    return { server, rt, read };
  }

  it('sends the bytes of @base64:<file> as base64, binary content intact', async () => {
    const { server, rt, read } = photoRuntime();
    expect(await main(rt, ['my-photo', 'set', '--content', '@base64:avatar.png'])).toBe(0);
    expect(read).toEqual(['avatar.png']);
    expect(server.toolCalls()[0]?.params['arguments']).toEqual({ content: PNG.toString('base64') });
  });

  it('keeps @@base64:x as the literal text', async () => {
    const { server, rt, read } = photoRuntime();
    expect(await main(rt, ['my-photo', 'set', '--content', '@@base64:x'])).toBe(0);
    expect(read).toEqual([]);
    expect(server.toolCalls()[0]?.params['arguments']).toEqual({ content: '@base64:x' });
  });

  it.each(['.env', '.env.local', 'id_rsa', 'tls.key', '.ssh/id_ed25519', 'certs/server.pem', '.git/config'])(
    'never reads %s, even with KANOP_ALLOW_FILE_READ=1',
    async (path) => {
      const { server, rt, read } = photoRuntime();
      rt.env['KANOP_ALLOW_FILE_READ'] = '1';
      expect(await main(rt, ['my-photo', 'set', '--content', `@base64:${path}`])).toBe(2);
      expect(rt.err()).toMatch(/looks like a secret file/);
      expect(read).toEqual([]);
      expect(server.toolCalls()).toEqual([]);
    },
  );

  it('needs KANOP_ALLOW_FILE_READ=1 outside the current directory', async () => {
    const { server, rt, read } = photoRuntime();
    expect(await main(rt, ['my-photo', 'set', '--content', '@base64:../avatar.png'])).toBe(2);
    expect(rt.err()).toMatch(/is outside the current directory/);
    expect(read).toEqual([]);
    expect(server.toolCalls()).toEqual([]);
  });

  it('reads a real binary file up to 32 MB', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kanop-photo-'));
    const big = join(dir, 'big.jpg');
    const fits = join(dir, 'fits.png');
    writeFileSync(big, Buffer.alloc(32 * 1024 * 1024 + 1));
    writeFileSync(fits, PNG);
    const server = fakeServer({ set_my_photo: (args) => json(args) });
    const rt = testRuntime(server.fetch, { readBytes: nodeRuntime().readBytes });
    rt.env['KANOP_ALLOW_FILE_READ'] = '1';
    expect(await main(rt, ['my-photo', 'set', '--content', `@base64:${big}`])).toBe(2);
    expect(rt.err()).toBe(`USAGE: --content: ${big} is larger than 32 MB
`);
    expect(await main(rt, ['my-photo', 'set', '--content', `@base64:${fits}`, '--json'])).toBe(0);
    expect(JSON.parse(rt.out())).toEqual({ content: PNG.toString('base64') });
  });
});

describe('HTTP and JSON-RPC answers', () => {
  const answer = (body: string, init: ResponseInit = {}) => (async () => new Response(body, init)) as unknown as typeof fetch;

  it('matches the answer by id and skips notifications in an event stream', async () => {
    const stream = [
      'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{}}',
      'data: {"jsonrpc":"2.0","id":99,"result":{"tools":[]}}',
      'data: {"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"take_task"}]}}',
    ].join('\n\n');
    const client = new McpClient('http://x', 't', answer(stream, { headers: { 'content-type': 'text/event-stream' } }));
    expect(await client.listTools()).toEqual([{ name: 'take_task' }]);
  });

  it('rejects an answer without the request id', async () => {
    const client = new McpClient('http://x', 't', answer('{"jsonrpc":"2.0","result":{}}', { headers: { 'content-type': 'application/json' } }));
    await expect(client.listTools()).rejects.toThrow('unexpected answer');
  });

  it.each([
    [400, 2, 'HTTP_400: request refused by the server'],
    [404, 1, 'HTTP_404: request refused by the server'],
    [500, 4, 'NETWORK_ERROR: HTTP 500 from the server'],
  ])('maps HTTP %i to exit %i', async (status, exit, line) => {
    const server = fakeServer();
    server.failWith(status);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['tools'])).toBe(exit);
    expect(rt.err()).toBe(`${line}\n`);
  });

  it.each([
    [404, undefined],
    [200, '<html>'],
  ])('whoami shows an unknown user when /api/v1/me answers %i', async (status, body) => {
    const server = fakeServer();
    server.meAnswers(status, body);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('user\t(unknown)\n');
  });

  it('whoami reads the user with get_current_user when the server has it, without the REST API', async () => {
    const tools = [...TOOLS, { name: 'get_current_user', inputSchema: { type: 'object', properties: {} } }];
    const server = fakeServer({ get_current_user: () => json({ id: 1, username: 'bob' }) }, tools);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('user\tbob\n');
    expect(server.toolCalls().map((c) => c.params['name'])).toEqual(['get_current_user']);
  });

  it('whoami shows the tool error when get_current_user fails', async () => {
    const tools = [...TOOLS, { name: 'get_current_user' }];
    const failing = () => ({ isError: true, content: [{ type: 'text', text: 'NOT_FOUND: account gone' }] });
    const server = fakeServer({ get_current_user: failing }, tools);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('user\t(unknown: NOT_FOUND: account gone)\n');
  });

  it('whoami still fails on an auth error from get_current_user', async () => {
    const server = fakeServer({}, [...TOOLS, { name: 'get_current_user' }]);
    const fetchFn = (async (input: string | URL | Request, init?: RequestInit) =>
      String(init?.body).includes('"tools/call"') ? new Response('', { status: 401 }) : server.fetch(input, init)) as typeof fetch;
    const rt = testRuntime(fetchFn);
    expect(await main(rt, ['whoami'])).toBe(3);
    expect(rt.err()).toMatch(/^UNAUTHORIZED: /);
  });
});

describe('misc review fixes', () => {
  it('drops generated groups named like a built-in command', async () => {
    const tools = [...TOOLS, { name: 'list_logins' }];
    const rt = testRuntime(fakeServer({}, tools).fetch);
    rt.env['KANOP_DEBUG'] = '1';
    expect(await main(rt, ['help'])).toBe(0);
    expect(rt.out()).not.toContain('login list');
    expect(rt.err()).toBe('DEBUG: list_logins skipped, group login is a built-in command; use kanop call\n');
  });

  it('refuses a token typed on a terminal', async () => {
    const rt = testRuntime(fakeServer().fetch, { stdinIsTTY: true });
    expect(await main(rt, ['login', '--url', 'http://localhost:8080', '--token-stdin'])).toBe(2);
    expect(rt.err()).toMatch(/^USAGE: pipe the token/);
  });

  it('keeps a result property in text content', () => {
    expect(resultData(json({ result: 1 }))).toEqual({ result: 1 });
    expect(resultData({ structuredContent: { result: 1 } })).toBe(1);
  });
});

describe('saving the file content of a result', () => {
  const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff]);
  const exportTool = {
    name: 'export_project',
    description: 'Export a whole project as a zip, returned as base64.',
    inputSchema: {
      type: 'object',
      properties: { projectId: { type: 'integer', format: 'int64', description: 'Numeric id of the project' } },
      required: ['projectId'],
    },
  };

  function exportRuntime() {
    const server = fakeServer(
      { export_project: () => json({ fileName: 'PAY-2026-12-06.zip', size: ZIP.length, content: ZIP.toString('base64') }) },
      [...TOOLS, exportTool],
    );
    const written: { path: string; data: Buffer }[] = [];
    const rt = testRuntime(server.fetch, {
      writeNewFile: async (path, data) => {
        written.push({ path, data });
      },
    });
    return { server, rt, written };
  }

  it('writes the decoded bytes to the file and prints the rest of the result', async () => {
    const { rt, written } = exportRuntime();
    expect(await main(rt, ['project', 'export', '--project', '5', '--save', 'PAY.zip', '--json'])).toBe(0);
    expect(written).toEqual([{ path: 'PAY.zip', data: ZIP }]);
    expect(JSON.parse(rt.out())).toEqual({ fileName: 'PAY-2026-12-06.zip', size: ZIP.length, savedTo: 'PAY.zip' });
  });

  it.each(['../PAY.zip', '/tmp/PAY.zip', '.env', '.git/hooks/pre-commit', 'PAY.zip:hidden', 'out/notes.md:x'])(
    'refuses %s before calling the server',
    async (path) => {
      const { server, rt, written } = exportRuntime();
      rt.env['KANOP_ALLOW_FILE_READ'] = '1';
      expect(await main(rt, ['project', 'export', '--project', '5', '--save', path])).toBe(2);
      expect(rt.err()).toMatch(/^USAGE: --save: /);
      expect(server.toolCalls()).toEqual([]);
      expect(written).toEqual([]);
    },
  );

  it('refuses a folder link that leads outside the current directory or into a secret folder', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'kanop-save-link-'));
    const cwd = join(root, 'work');
    mkdirSync(join(cwd, '.git', 'hooks'), { recursive: true });
    mkdirSync(join(root, 'outside'));
    mkdirSync(join(cwd, 'out'));
    try {
      symlinkSync(join(root, 'outside'), join(cwd, 'away'), 'junction');
      symlinkSync(join(cwd, '.git', 'hooks'), join(cwd, 'hooks'), 'junction');
    } catch {
      context.skip();
    }
    expect(fileWriteRefusal('PAY.zip', cwd)).toBeUndefined();
    expect(fileWriteRefusal('out/PAY.zip', cwd)).toBeUndefined();
    expect(fileWriteRefusal('away/PAY.zip', cwd)).toMatch(/outside the current directory/);
    expect(fileWriteRefusal('hooks/pre-commit', cwd)).toMatch(/secret file/);
    expect(fileWriteRefusal('missing/PAY.zip', cwd)).toMatch(/does not exist/);
  });

  it('never replaces an existing file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kanop-save-'));
    const cwd = process.cwd();
    process.chdir(dir);
    try {
      writeFileSync('PAY.zip', 'keep');
      const server = fakeServer({ export_project: () => json({ content: ZIP.toString('base64') }) }, [...TOOLS, exportTool]);
      const rt = testRuntime(server.fetch, { writeNewFile: nodeRuntime().writeNewFile });
      expect(await main(rt, ['project', 'export', '--project', '5', '--save', 'PAY.zip'])).toBe(2);
      expect(rt.err()).toBe('USAGE: --save: PAY.zip already exists\n');
      expect(readFileSync('PAY.zip', 'utf8')).toBe('keep');
      expect(await main(rt, ['project', 'export', '--project', '5', '--save', 'new.zip'])).toBe(0);
      expect(readFileSync('new.zip')).toEqual(ZIP);
    } finally {
      process.chdir(cwd);
    }
  });

  it('refuses --save on a result without file content', async () => {
    const server = fakeServer({ list_stories: () => json([]) });
    const written: string[] = [];
    const rt = testRuntime(server.fetch, {
      writeNewFile: async (path) => {
        written.push(path);
      },
    });
    expect(await main(rt, ['story', 'list', '--project', '5', '--save', 'out.json'])).toBe(2);
    expect(rt.err()).toBe('USAGE: --save: this command returns no file content\n');
    expect(written).toEqual([]);
  });
});
