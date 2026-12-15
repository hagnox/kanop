// SPDX-License-Identifier: AGPL-3.0-only
import { statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { configFile, saveConfig } from '../src/config.js';
import { main } from '../src/main.js';
import { TOOLS, fakeServer, json, testRuntime } from './fixtures.js';

const story = { id: 21, uid: 7, name: 'Login', type: 'USER_STORY', state: 'SUGGESTED', rank: 1 };

describe('tool commands', () => {
  it('calls the tool behind a generated alias and prints TSV', async () => {
    const server = fakeServer({ create_story: (args) => json({ ...story, ...args }) });
    const rt = testRuntime(server.fetch);
    const code = await main(rt, ['story', 'create', '--project', '3', '--name', 'Login', '--type', 'user_story']);
    expect(code).toBe(0);
    expect(server.toolCalls()[0]?.params).toEqual({
      name: 'create_story',
      arguments: { projectId: 3, name: 'Login', type: 'USER_STORY' },
    });
    expect(server.calls[0]?.authorization).toBe('Bearer secret-token');
    expect(rt.out()).toBe('id\t21\nuid\t7\nname\tLogin\ntype\tUSER_STORY\nstate\tSUGGESTED\nrank\t1\nprojectId\t3\n');
  });

  it('routes a qualified alias and the raw call form', async () => {
    const server = fakeServer({
      list_sprint_tasks: () => json([{ id: 1, state: 'TODO' }]),
      update_task_state: () => json({ id: 1, state: 'DONE' }),
    });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['task', 'list', '--project', '1', '--sprint', '2', '-q'])).toBe(0);
    expect(await main(rt, ['call', 'update_task_state', '--projectId', '1', '--taskId', '1', '--state', 'done', '--fields', 'state'])).toBe(0);
    expect(server.toolCalls().map((c) => c.params['name'])).toEqual(['list_sprint_tasks', 'update_task_state']);
    expect(rt.out()).toBe('1\nstate\tDONE\n');
  });

  it('reads one acceptance test of a story by its id', async () => {
    const id = (description: string) => ({ type: 'integer', format: 'int64', description });
    const getTest = {
      name: 'get_acceptance_test',
      description: 'Get one acceptance test of a story by its id.',
      inputSchema: {
        type: 'object',
        properties: {
          projectId: id('Numeric id of the project'),
          storyId: id('Numeric id of the story'),
          acceptanceTestId: id('Numeric id of the acceptance test'),
        },
        required: ['projectId', 'storyId', 'acceptanceTestId'],
      },
    };
    const server = fakeServer(
      { get_acceptance_test: () => json({ id: 541, uid: 373, storyId: 286, name: 'Valid login', state: 'TO_CHECK' }) },
      [getTest],
    );
    const rt = testRuntime(server.fetch);
    const code = await main(rt, ['acceptance-test', 'get', '--project', '3', '--story', '286', '--acceptance-test', '541']);
    expect(code).toBe(0);
    expect(server.toolCalls()[0]?.params).toEqual({
      name: 'get_acceptance_test',
      arguments: { projectId: 3, storyId: 286, acceptanceTestId: 541 },
    });
    expect(rt.out()).toBe('id\t541\nuid\t373\nstoryId\t286\nname\tValid login\nstate\tTO_CHECK\n');
  });

  it('prints the schema with --help instead of calling', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['task', 'update-state', '--help'])).toBe(0);
    expect(rt.out()).toContain('update_task_state (kanop task update-state): Move a task');
    expect(rt.out()).toContain('--state TODO|IN_PROGRESS|DONE\trequired');
    expect(server.toolCalls()).toHaveLength(0);
  });
});

describe('positional id', () => {
  it('maps one positional argument to the entity id parameter', async () => {
    const server = fakeServer({ estimate_story: (args) => json({ id: args['storyId'] }), list_sprint_tasks: () => json([]) });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'estimate', '7', '--project', '1', '--effort', '3'])).toBe(0);
    expect(await main(rt, ['story', 'estimate', '--project', '1', '--effort', '3', '8'])).toBe(0);
    expect(server.toolCalls().map((c) => c.params['arguments'])).toEqual([
      { projectId: 1, storyId: 7, effort: 3 },
      { projectId: 1, storyId: 8, effort: 3 },
    ]);
    expect(await main(rt, ['call', 'estimate_story', '9', '--project', '1'])).toBe(0);
  });

  it('takes a reference as the positional id', async () => {
    const server = fakeServer({ estimate_story: (args) => json({ id: 12, ref: args['storyId'] }) });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'estimate', 'KAN-12', '--project', '1', '--effort', '3'])).toBe(0);
    expect(server.toolCalls()[0]?.params['arguments']).toEqual({ projectId: 1, storyId: 'KAN-12', effort: 3 });
  });

  it('maps the positional to the only id not already given as a flag', async () => {
    const server = fakeServer({ plan_story: () => json({ id: 24 }) });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'plan', '24', '--sprint', '1', '--project', '1'])).toBe(0);
    expect(server.toolCalls()[0]?.params['arguments']).toMatchObject({ storyId: 24, sprintId: 1 });
    expect(await main(rt, ['story', 'plan', '24', '--project', '1'])).toBe(2);
    expect(rt.err()).toContain('ambiguous positional argument, use --story, --sprint');
  });

  it('rejects an ambiguous, duplicated or useless positional argument', async () => {
    const rt = testRuntime(fakeServer().fetch);
    expect(await main(rt, ['task', 'list', '5', '--project', '1'])).toBe(2);
    expect(rt.err()).toBe('USAGE: task list needs --sprint or --story\n');
    const dup = testRuntime(fakeServer().fetch);
    expect(await main(dup, ['story', 'estimate', '7', '--project', '1', '--story', '7'])).toBe(2);
    expect(dup.err()).toContain('are the same parameter');
    const none = testRuntime(fakeServer().fetch);
    expect(await main(none, ['sprint', 'list', '3', '--project', '1'])).toBe(2);
    expect(none.err()).toContain('takes no positional argument');
    expect(await main(none, ['story', 'estimate', '7', '8', '--project', '1'])).toBe(2);
  });
});

describe('errors and exit codes', () => {
  it('prints a bare error code with a generic text and the ids sent', async () => {
    const server = fakeServer({ estimate_story: () => ({ isError: true, content: [{ type: 'text', text: 'STORY_NOT_FOUND' }] }) });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'estimate', '99', '--project', '1'])).toBe(1);
    expect(rt.err()).toBe('STORY_NOT_FOUND: Story not found (projectId=1, storyId=99)\n');
  });

  it('prints a tool error as one line and exits 1', async () => {
    const server = fakeServer({
      list_stories: () => ({ isError: true, content: [{ type: 'text', text: 'FORBIDDEN: Access denied' }] }),
    });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'list', '--project', '9'])).toBe(1);
    expect(rt.err()).toBe('FORBIDDEN: Access denied\n');
    expect(rt.out()).toBe('');
  });

  it('prints which field is invalid and its limit', async () => {
    const message = 'description: at most 3000 characters; name: at most 100 characters';
    const server = fakeServer({
      create_story: () => ({
        isError: true,
        content: [{ type: 'text', text: `VALIDATION_ERROR: ${message}` }],
        structuredContent: { code: 'VALIDATION_ERROR', message, fields: { description: 'at most 3000 characters', name: 'at most 100 characters' } },
      }),
    });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'create', '--project', '1', '--type', 'DEFECT', '--name', 'n'.repeat(101), '--description', 'd'.repeat(3001)])).toBe(1);
    expect(rt.err()).toBe(`VALIDATION_ERROR: ${message}\n`);
    expect(rt.err()).not.toContain('nnnn');
    expect(rt.out()).toBe('');
  });

  it('exits 2 on usage errors without calling the server', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'create', '--project', '1'])).toBe(2);
    expect(rt.err()).toBe('USAGE: story create is missing --name, --type\n');
    expect(server.toolCalls()).toHaveLength(0);
  });

  it('exits 3 when the token is rejected or missing', async () => {
    const server = fakeServer();
    server.failWith(401);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['tools'])).toBe(3);
    expect(rt.err()).toMatch(/^UNAUTHORIZED: /);

    const forbidden = fakeServer();
    forbidden.failWith(403);
    const rt403 = testRuntime(forbidden.fetch);
    expect(await main(rt403, ['tools'])).toBe(3);
    expect(rt403.err()).toBe('FORBIDDEN: token lacks the kanop.mcp scope\n');

    const anonymous = testRuntime(fakeServer().fetch);
    delete anonymous.env['KANOP_TOKEN'];
    expect(await main(anonymous, ['tools'])).toBe(3);
    expect(anonymous.err()).toMatch(/^NOT_LOGGED_IN: /);
  });

  it('exits 4 when the server cannot be reached', async () => {
    const server = fakeServer();
    server.goOffline();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['tools'])).toBe(4);
    expect(rt.err()).toBe('NETWORK_ERROR: cannot reach kanop.test (ECONNREFUSED)\n');
  });

  it('maps JSON-RPC parameter errors to usage', async () => {
    const rt = testRuntime(fakeServer().fetch);
    expect(await main(rt, ['call', 'list_stories', '--project', '1'])).toBe(2);
    expect(rt.err()).toBe('MCP_ERROR: Unknown tool: list_stories\n');
  });

  it('never prints the token', async () => {
    const server = fakeServer();
    server.failWith(401);
    const rt = testRuntime(server.fetch);
    await main(rt, ['whoami']);
    expect(rt.out() + rt.err()).not.toContain('secret-token');
  });
});

describe('catalogue cache', () => {
  it('reuses the cached tool list until the TTL expires or --refresh', async () => {
    const server = fakeServer({ list_stories: () => json([]) });
    let now = 0;
    const rt = testRuntime(server.fetch, { now: () => now });
    const lists = () => server.calls.filter((c) => c.method === 'tools/list').length;
    await main(rt, ['story', 'list', '--project', '1']);
    await main(rt, ['story', 'list', '--project', '1']);
    expect(lists()).toBe(1);
    await main(rt, ['story', 'list', '--project', '1', '--refresh']);
    expect(lists()).toBe(2);
    now = 3601 * 1000;
    await main(rt, ['tools']);
    expect(lists()).toBe(3);
    rt.env['KANOP_CACHE_TTL'] = '0';
    await main(rt, ['tools']);
    expect(lists()).toBe(4);
  });
});

describe('project keys and default project', () => {
  const projectServer = () => {
    let projects = [{ id: 5, pkey: 'PAY' }];
    const server = fakeServer({
      list_projects: (args) => json(args['scope'] === 'public' ? [] : projects),
      list_stories: (args) => json([{ id: 1, projectId: args['projectId'] }]),
    });
    const projectLists = () => server.toolCalls().filter((c) => c.params['name'] === 'list_projects').length;
    const storyProjects = () =>
      server.toolCalls()
        .filter((c) => c.params['name'] === 'list_stories')
        .map((c) => (c.params['arguments'] as Record<string, unknown>)['projectId']);
    return { server, projectLists, storyProjects, addProject: (id: number, pkey: string) => (projects = [...projects, { id, pkey }]) };
  };

  it('resolves a key through list_projects and caches it, reloading on a miss', async () => {
    const { server, projectLists, storyProjects, addProject } = projectServer();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'list', '--project', 'pay'])).toBe(0);
    expect(await main(rt, ['story', 'list', '--project', 'PAY'])).toBe(0);
    expect(projectLists()).toBe(2);
    addProject(6, 'CRM');
    expect(await main(rt, ['story', 'list', '--project', 'crm'])).toBe(0);
    expect(projectLists()).toBe(4);
    expect(storyProjects()).toEqual([5, 5, 6]);
    expect(await main(rt, ['story', 'list', '--project', 'NOPE'])).toBe(1);
    expect(rt.err()).toBe('PROJECT_NOT_FOUND: no visible project with key NOPE\n');
  });

  it('uses the project chosen with kanop use, overridden by KANOP_PROJECT and the flag', async () => {
    const { server, storyProjects } = projectServer();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['use', 'pay'])).toBe(0);
    expect(rt.out()).toBe('default project PAY (id 5)\n');
    expect(await main(rt, ['story', 'list'])).toBe(0);
    expect(await main(rt, ['story', 'list', '--project', '9'])).toBe(0);
    rt.env['KANOP_PROJECT'] = '8';
    expect(await main(rt, ['story', 'list'])).toBe(0);
    expect(storyProjects()).toEqual([5, 9, 8]);
    delete rt.env['KANOP_PROJECT'];
    expect(await main(rt, ['use', '--clear'])).toBe(0);
    expect(await main(rt, ['story', 'list'])).toBe(2);
    expect(rt.err()).toBe('USAGE: story list is missing --project\n');
  });

  it('refuses to use an unknown key', async () => {
    const rt = testRuntime(projectServer().server.fetch);
    expect(await main(rt, ['use', 'ZZZ'])).toBe(1);
    expect(await main(rt, ['use'])).toBe(0);
    expect(rt.out()).toBe('no default project\n');
  });
});

describe('malformed commands', () => {
  it('refuses an option before the command with exit 2 and does nothing', async () => {
    const server = fakeServer();
    for (const argv of [
      ['--project', 'KAN', 'task', 'update', '--task', '1', '--notes', 'x'],
      ['--json'],
      ['-x', 'task', 'get'],
      ['--fields=id', 'story', 'list'],
    ]) {
      const rt = testRuntime(server.fetch);
      expect(await main(rt, argv)).toBe(2);
      expect(rt.out()).toBe('');
      const option = argv[0]!.split('=')[0];
      expect(rt.err()).toBe(`USAGE: ${option} goes after the command: kanop <group> <verb> ${option} ...\n`);
    }
    expect(server.calls).toHaveLength(0);
  });

  it('prints the usage on stderr with exit 2 when the command is missing', async () => {
    const rt = testRuntime(fakeServer().fetch);
    expect(await main(rt, [])).toBe(2);
    expect(rt.out()).toBe('');
    expect(rt.err()).toMatch(/^Usage: kanop <group> <verb>/);
    expect(rt.err()).toMatch(/USAGE: missing command\n$/);
  });

  it('exits 2 on a missing verb and on an unknown option', async () => {
    const rt = testRuntime(fakeServer().fetch);
    expect(await main(rt, ['task'])).toBe(2);
    expect(rt.err()).toMatch(/^USAGE: task <verb>: /);
    const unknown = testRuntime(fakeServer().fetch);
    expect(await main(unknown, ['story', 'list', '--project', '1', '--bogus'])).toBe(2);
    expect(unknown.err()).toBe('USAGE: unknown flag --bogus for story list\n');
  });

  it('keeps exit 0 for the help asked for, alone, for a group or for a command', async () => {
    const usage = testRuntime(fakeServer().fetch);
    expect(await main(usage, ['--help'])).toBe(0);
    expect(usage.out()).toMatch(/^Usage: kanop <group> <verb>/);

    const group = testRuntime(fakeServer().fetch);
    expect(await main(group, ['task', '--help'])).toBe(0);
    expect(group.out()).toMatch(/^Usage: kanop task <verb> \[flags\]/);
    expect(group.out()).toContain('  task list ');
    expect(group.out()).not.toContain('  story ');
    expect(group.err()).toBe('');

    const command = testRuntime(fakeServer().fetch);
    expect(await main(command, ['story', 'list', '--help'])).toBe(0);
    expect(command.out()).toContain('--project N');

    const short = testRuntime(fakeServer().fetch);
    expect(await main(short, ['-h'])).toBe(0);
    expect(short.out()).toMatch(/^Usage: kanop <group> <verb>/);

    const builtInOnly = testRuntime(fakeServer().fetch);
    expect(await main(builtInOnly, ['user', '--help'])).toBe(0);
    expect(builtInOnly.out()).toContain('  user set-password ');
  });

  it('prints the version only when --version is alone', async () => {
    const server = fakeServer();
    const alone = testRuntime(server.fetch);
    expect(await main(alone, ['--version'])).toBe(0);
    expect(alone.out()).not.toBe('');
    const followed = testRuntime(server.fetch);
    expect(await main(followed, ['--version', 'task', 'update', '--task', '1', '--notes', 'x'])).toBe(2);
    expect(followed.err()).toBe('USAGE: --version takes no other argument\n');
    expect(server.calls).toHaveLength(0);
  });
});

describe('help', () => {
  it('prints a compact usage text with one line per command', async () => {
    const rt = testRuntime(fakeServer().fetch);
    expect(await main(rt, ['help', '--compact'])).toBe(0);
    const lines = rt.out().trim().split('\n');
    expect(lines).toContain('task list --sprint N --project N');
    expect(lines).toContain('story create --project N --name S --type USER_STORY|DEFECT|TECHNICAL_STORY [--description S] [--business-value N]');
    expect(lines).toContain('project create --pkey S --name S --start-date yyyy-mm-dd [--private-project]');
  });

  it('shows the default project in the schema help and in the compact conventions', async () => {
    const rt = testRuntime(fakeServer().fetch);
    rt.env['KANOP_PROJECT'] = 'PAY';
    expect(await main(rt, ['story', 'list', '--help'])).toBe(0);
    expect(rt.out()).toContain('--project N\toptional (default: PAY)\t');
    await main(rt, ['help', '--compact']);
    expect(rt.out()).toContain('--project takes an id or a key; default: PAY.');
    const none = testRuntime(fakeServer().fetch);
    await main(none, ['story', 'list', '--help']);
    expect(none.out()).toContain('--project N\trequired\t');
  });

  it('shows --project optional in the compact usage once a default project is set', async () => {
    const rt = testRuntime(fakeServer().fetch);
    rt.env['KANOP_PROJECT'] = '8';
    expect(await main(rt, ['help', '--compact'])).toBe(0);
    expect(rt.out().trim().split('\n')).toContain('task list --sprint N [--project N]');
  });

  it('lists tools and prints a schema', async () => {
    const rt = testRuntime(fakeServer().fetch);
    await main(rt, ['tools']);
    expect(rt.out()).toContain('create_story\tCreate a story in the sandbox of a project.\n');
    await main(rt, ['schema', 'story', 'list']);
    expect(rt.out()).toContain('--bucket SANDBOX|BACKLOG\toptional\tSANDBOX or BACKLOG');
    await main(rt, ['schema', 'set_member_roles']);
    expect(rt.out()).toContain('--roles PRODUCT_OWNER|SCRUM_MASTER|TEAM_MEMBER,...\trequired');
  });
});

describe('login, whoami, logout', () => {
  it('stores the token from stdin in a private config file', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch, { readStdin: async () => 'pat-from-stdin\n' });
    delete rt.env['KANOP_URL'];
    delete rt.env['KANOP_TOKEN'];
    expect(await main(rt, ['login', '--url', 'https://kanop.example/mcp/', '--token-stdin'])).toBe(0);
    expect(server.calls[0]?.authorization).toBe('Bearer pat-from-stdin');
    expect(rt.out()).toMatch(/^logged in to https:\/\/kanop\.example \((12 tools)\)/);
    expect(rt.out()).not.toContain('pat-from-stdin');
    const file = configFile(rt);
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ url: 'https://kanop.example', token: 'pat-from-stdin' });
    if (process.platform !== 'win32') {
      expect(statSync(file).mode & 0o777).toBe(0o600);
    }

    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('url\thttps://kanop.example\nuser\t(unknown: the token has no kanop.api scope)\ntools\t12\n');

    expect(await main(rt, ['logout'])).toBe(0);
    expect(await main(rt, ['whoami'])).toBe(3);
  });

  it('requires --token-stdin and does not save a rejected token', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch, { readStdin: async () => 'bad' });
    expect(await main(rt, ['login', '--url', 'http://localhost:8080'])).toBe(2);
    server.failWith(401);
    expect(await main(rt, ['login', '--url', 'http://localhost:8080', '--token-stdin'])).toBe(3);
    await expect(readFile(configFile(rt), 'utf8')).rejects.toThrow();
  });

  it('warns before sending a token over plain http to a remote host allowed with KANOP_INSECURE_HTTP', async () => {
    const rt = testRuntime(fakeServer().fetch, { readStdin: async () => 'pat' });
    rt.env['KANOP_INSECURE_HTTP'] = '1';
    expect(await main(rt, ['login', '--url', 'http://kanop.example', '--token-stdin'])).toBe(0);
    expect(rt.err()).toBe('WARNING: the token is sent over plain http\n');
  });

  it('keeps one login per profile and acts with the selected one', async () => {
    const server = fakeServer();
    let stdin = 'admin-token';
    const rt = testRuntime(server.fetch, { readStdin: async () => stdin });
    delete rt.env['KANOP_URL'];
    delete rt.env['KANOP_TOKEN'];
    expect(await main(rt, ['login', '--url', 'http://localhost:8282', '--token-stdin'])).toBe(0);
    stdin = 'po-token';
    expect(await main(rt, ['login', '--url', 'http://localhost:8282', '--token-stdin', '--profile', 'po'])).toBe(0);
    expect(rt.out()).toContain('(profile po)');
    expect(rt.out()).not.toContain('po-token');
    expect(JSON.parse(await readFile(configFile(rt), 'utf8'))).toEqual({
      url: 'http://localhost:8282',
      token: 'admin-token',
      profiles: { po: { url: 'http://localhost:8282', token: 'po-token' } },
    });

    await main(rt, ['--profile', 'po', 'story', 'list', '--project', '3']);
    expect(server.calls.at(-1)?.authorization).toBe('Bearer po-token');
    rt.env['KANOP_PROFILE'] = 'po';
    await main(rt, ['story', 'list', '--project', '3']);
    expect(server.calls.at(-1)?.authorization).toBe('Bearer po-token');
    await main(rt, ['story', 'list', '--project', '3', '--profile=default']);
    expect(server.calls.at(-1)?.authorization).toBe('Bearer admin-token');
    delete rt.env['KANOP_PROFILE'];

    await main(rt, ['profiles']);
    expect(rt.out()).toContain('profile\turl\tproject\ndefault *\thttp://localhost:8282\t\npo\thttp://localhost:8282\t\n');
    expect(rt.out()).not.toContain('-token');

    expect(await main(rt, ['logout', '--profile', 'po'])).toBe(0);
    expect(await main(rt, ['whoami', '--profile', 'po'])).toBe(3);
    expect(rt.err()).toContain('kanop login --url <url> --token-stdin --profile po');
    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('profile\tdefault');
  });

  it('keeps the default project per profile', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['use', '3', '--profile', 'sm'])).toBe(0);
    await main(rt, ['use']);
    expect(rt.out()).toContain('no default project');
    await main(rt, ['use', '--profile', 'sm']);
    expect(rt.out()).toMatch(/3\n$/);
  });

  it('reads a config written before profiles and keeps named profiles on default logout', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch, { readStdin: async () => 'po-token' });
    delete rt.env['KANOP_URL'];
    delete rt.env['KANOP_TOKEN'];
    await saveConfig(rt, { url: 'http://localhost:8282', token: 'old-token', project: 'KAN' });
    await main(rt, ['story', 'list', '--project', '3']);
    expect(server.calls.at(-1)?.authorization).toBe('Bearer old-token');
    await main(rt, ['login', '--url', 'http://localhost:8282', '--token-stdin', '--profile', 'po']);
    expect(await main(rt, ['logout'])).toBe(0);
    expect(JSON.parse(await readFile(configFile(rt), 'utf8'))).toEqual({
      profiles: { po: { url: 'http://localhost:8282', token: 'po-token' } },
    });
    expect(await main(rt, ['whoami', '--profile', 'constructor'])).toBe(3);
  });

  it('lets KANOP_URL and KANOP_TOKEN override the selected profile', async () => {
    const server = fakeServer();
    const rt = testRuntime(server.fetch, { readStdin: async () => 'po-token' });
    await main(rt, ['login', '--url', 'http://localhost:8282', '--token-stdin', '--profile', 'po']);
    await main(rt, ['story', 'list', '--project', '3', '--profile', 'po']);
    expect(server.calls.at(-1)?.authorization).toBe('Bearer secret-token');
  });

  it('rejects an invalid profile name', async () => {
    const rt = testRuntime(fakeServer().fetch);
    expect(await main(rt, ['whoami', '--profile', '../x'])).toBe(2);
    expect(await main(rt, ['whoami', '--profile'])).toBe(2);
    rt.env['KANOP_PROFILE'] = 'a b';
    expect(await main(rt, ['whoami'])).toBe(2);
  });

  it('shows the user name when the token also has kanop.api', async () => {
    const server = fakeServer();
    server.meAnswers(200);
    const rt = testRuntime(server.fetch);
    await main(rt, ['whoami']);
    expect(rt.out()).toContain('user\talice\n');
    expect(rt.out()).toContain('token\tfrom KANOP_TOKEN');
  });
});

describe('token limits', () => {
  const currentTokenTool = { name: 'get_current_token', description: 'Describe the credential', inputSchema: { type: 'object', properties: {} } };
  const refused = (text: string) => () => ({ isError: true, content: [{ type: 'text', text }] });
  const limited = {
    type: 'PERSONAL_ACCESS_TOKEN',
    level: 'READ',
    projects: [{ id: 1, pkey: 'KAN', name: 'Kanop', archived: false }, { id: 2, pkey: 'OLD', name: 'Old', archived: true }],
  };

  it('shows the level and the projects of the token in use', async () => {
    const server = fakeServer({ get_current_token: () => json(limited) }, [...TOOLS, currentTokenTool]);
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('level\tread only\nprojects\tKAN, OLD (archived)\n');
  });

  it('shows nothing more with an older server, and a full token as read and write on all projects', async () => {
    const older = testRuntime(fakeServer().fetch);
    expect(await main(older, ['whoami'])).toBe(0);
    expect(older.out()).not.toContain('level\t');
    const full = fakeServer({ get_current_token: () => json({ type: 'OAUTH', level: 'WRITE', projects: null }) }, [...TOOLS, currentTokenTool]);
    const rt = testRuntime(full.fetch);
    expect(await main(rt, ['whoami'])).toBe(0);
    expect(rt.out()).toContain('level\tread and write\nprojects\tall\n');
  });

  it('explains a write refused to a read-only token', async () => {
    const server = fakeServer({ create_story: refused('TOKEN_READ_ONLY: This access token is read-only') });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'create', '--project', '1', '--type', 'DEFECT', '--name', 'n'])).toBe(1);
    expect(rt.err()).toBe(
      'TOKEN_READ_ONLY: This access token is read-only (this token only reads; create a read and write token in Settings > My account > Access tokens and log in with it)\n',
    );
  });

  it('names the projects of a limited token on its own FORBIDDEN, not on a role refusal', async () => {
    const server = fakeServer(
      {
        create_project: refused('FORBIDDEN: This access token is limited to some projects'),
        create_story: refused('FORBIDDEN: Access denied'),
        get_current_token: () => json(limited),
      },
      [...TOOLS, currentTokenTool],
    );
    const rt = testRuntime(server.fetch);
    const create = ['project', 'create', '--name', 'New', '--pkey', 'NEW', '--start-date', '2026-12-01', '--private-project', 'true'];
    expect(await main(rt, create)).toBe(1);
    expect(rt.err()).toBe(
      'FORBIDDEN: This access token is limited to some projects (this token only reaches KAN, OLD (archived); kanop whoami shows its limits)\n',
    );
    const other = testRuntime(server.fetch);
    expect(await main(other, ['story', 'create', '--project', '1', '--type', 'DEFECT', '--name', 'n'])).toBe(1);
    expect(other.err()).toBe('FORBIDDEN: Access denied\n');
  });

  it('names the projects of a limited token when a project is not found, and nothing more for a full token', async () => {
    const server = fakeServer(
      { list_stories: refused('PROJECT_NOT_FOUND: Project not found'), get_current_token: () => json(limited) },
      [...TOOLS, currentTokenTool],
    );
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'list', '--project', '9'])).toBe(1);
    expect(rt.err()).toBe('PROJECT_NOT_FOUND: Project not found (this token only reaches KAN, OLD (archived); kanop whoami shows its limits)\n');

    const full = fakeServer(
      { list_stories: refused('PROJECT_NOT_FOUND: Project not found'), get_current_token: () => json({ level: 'WRITE', projects: null }) },
      [...TOOLS, currentTokenTool],
    );
    const other = testRuntime(full.fetch);
    expect(await main(other, ['story', 'list', '--project', '9'])).toBe(1);
    expect(other.err()).toBe('PROJECT_NOT_FOUND: Project not found\n');
  });
});
