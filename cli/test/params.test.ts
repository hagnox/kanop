// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import type { Tool } from '../src/mcp.js';
import { paramSpecs, parseToolArgs, type ValueSources } from '../src/params.js';
import { TOOLS } from './fixtures.js';

const tool = (name: string): Tool => TOOLS.find((t) => t.name === name) as Tool;

const sources = (files: Record<string, string> = {}, stdin = ''): ValueSources => ({
  readFile: async (path) => {
    const content = files[path];
    if (content === undefined) {
      throw new Error('missing');
    }
    return content;
  },
  readBytes: async () => {
    throw new Error('missing');
  },
  readStdin: async () => stdin,
});

const parse = (name: string, argv: string[], src = sources()) => parseToolArgs(tool(name), argv, name, src);

describe('flag specs', () => {
  it('derives short, kebab and schema names', () => {
    const project = paramSpecs(tool('create_story')).find((s) => s.name === 'projectId');
    expect(project?.flags).toEqual(['project', 'project-id', 'projectId']);
    const value = paramSpecs(tool('create_story')).find((s) => s.name === 'businessValue');
    expect(value?.flags).toEqual(['business-value', 'businessValue']);
  });
});

describe('argument parsing', () => {
  it('converts integers and normalizes enums', async () => {
    const { args } = await parse('create_story', ['--project', '3', '--name', 'Login', '--type', 'defect', '--business-value=5']);
    expect(args).toEqual({ projectId: 3, name: 'Login', type: 'DEFECT', businessValue: 5 });
  });

  it('sends an id as a number and a reference as text, for the server to resolve', async () => {
    expect((await parse('list_stories', ['--project', 'KAN', '--sprint', '33'])).args['sprintId']).toBe(33);
    for (const sprint of ['S7', 'current', 'next', 'last']) {
      expect((await parse('list_stories', ['--project', 'KAN', '--sprint', sprint])).args['sprintId']).toBe(sprint);
    }
  });

  it('accepts any alias of a parameter', async () => {
    const { args } = await parse('list_stories', ['--projectId', '3', '--sprint-id', '4']);
    expect(args).toEqual({ projectId: 3, sprintId: 4 });
  });

  it('reports every missing required flag', async () => {
    await expect(parse('create_story', ['--project', '3'])).rejects.toThrow('create_story is missing --name, --type');
  });

  it('rejects values outside the enum', async () => {
    await expect(parse('list_stories', ['--project', '1', '--bucket', 'DONE'])).rejects.toThrow(
      '--bucket must be one of SANDBOX, BACKLOG',
    );
  });

  it('rejects malformed numbers and dates', async () => {
    await expect(parse('create_story', ['--project', '1', '--name', 'n', '--type', 'defect', '--business-value', 'abc'])).rejects.toThrow(
      '--business-value expects an integer, got abc',
    );
    await expect(parse('list_stories', ['--project', '1', '--sprint', 'S 7'])).rejects.toThrow(
      '--sprint expects an id or a reference such as KAN-12, got S 7',
    );
    await expect(parse('list_stories', ['--project', 'a-b'])).rejects.toThrow('--project expects a project id or key, got a-b');
    await expect(parse('estimate_story', ['--project', '1', '--story', '2', '--effort', 'x'])).rejects.toThrow('expects a number');
    await expect(
      parse('create_project', ['--pkey', 'K', '--name', 'n', '--start-date', '07/11/2026', '--private-project']),
    ).rejects.toThrow('expects a date yyyy-MM-dd');
  });

  it('parses decimals, booleans and negated booleans', async () => {
    expect((await parse('estimate_story', ['--project', '1', '--story', '2', '--effort', '2.5'])).args['effort']).toBe(2.5);
    const base = ['--pkey', 'K', '--name', 'n', '--start-date', '2026-11-07'];
    expect((await parse('create_project', [...base, '--private-project'])).args['privateProject']).toBe(true);
    expect((await parse('create_project', [...base, '--no-private-project'])).args['privateProject']).toBe(false);
  });

  it('accepts --x, --no-x, --x true and --x=false for booleans', async () => {
    const base = ['--pkey', 'K', '--name', 'n', '--start-date', '2026-11-07'];
    const flag = async (extra: string[]) => (await parse('create_project', [...base, ...extra])).args['privateProject'];
    expect(await flag(['--private-project', 'true'])).toBe(true);
    expect(await flag(['--private-project', 'FALSE'])).toBe(false);
    expect(await flag(['--private-project=false'])).toBe(false);
    expect(await flag(['--private-project=true'])).toBe(true);
    expect(await flag(['--privateProject', 'true'])).toBe(true);
  });

  it('sends false for an absent required boolean and shows it as optional', async () => {
    const base = ['--pkey', 'K', '--name', 'n', '--start-date', '2026-11-07'];
    expect((await parse('create_project', base)).args['privateProject']).toBe(false);
    expect(paramSpecs(tool('create_project')).find((s) => s.name === 'privateProject')?.required).toBe(false);
  });

  it('parses lists from commas and repeated flags', async () => {
    const { args } = await parse('set_member_roles', ['--project', '1', '--user', '2', '--roles', 'team_member,scrum_master', '--roles', 'PRODUCT_OWNER']);
    expect(args['roles']).toEqual(['TEAM_MEMBER', 'SCRUM_MASTER', 'PRODUCT_OWNER']);
    await expect(parse('set_member_roles', ['--project', '1', '--user', '2', '--roles', 'BOSS'])).rejects.toThrow('must be one of');
  });

  it('takes lists of objects as JSON, inline, repeated, as an array or from a file', async () => {
    const templateTool: Tool = {
      name: 'create_story_template',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          tasks: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' } } } },
        },
        required: ['name'],
      },
    } as Tool;
    const run = (argv: string[], src = sources()) => parseToolArgs(templateTool, argv, 'create_story_template', src);
    const inline = await run(['--name', 'T', '--tasks', '{"name":"Design, then build"}', '--tasks', '[{"name":"Test"},{"name":"Ship"}]']);
    expect(inline.args['tasks']).toEqual([{ name: 'Design, then build' }, { name: 'Test' }, { name: 'Ship' }]);
    const fromFile = await run(['--name', 'T', '--tasks', '@tasks.json'], sources({ 'tasks.json': '[{"name":"Review"}]' }));
    expect(fromFile.args['tasks']).toEqual([{ name: 'Review' }]);
    await expect(run(['--name', 'T', '--tasks', 'Design,Build'])).rejects.toThrow('--tasks expects a JSON object or array of objects');
    await expect(run(['--name', 'T', '--tasks', '["Design"]'])).rejects.toThrow('--tasks expects a JSON object or array of objects');
    expect(paramSpecs(templateTool).find((s) => s.name === 'tasks')?.item?.type).toBe('object');
  });

  it('reads @file and stdin for strings', async () => {
    const src = sources({ 'story.md': 'As a user\nI log in\n' }, 'from stdin\n');
    const { args } = await parse('create_story', ['--project', '1', '--type', 'USER_STORY', '--name', '-', '--description', '@story.md'], src);
    expect(args['name']).toBe('from stdin');
    expect(args['description']).toBe('As a user\nI log in');
    const literal = await parse('create_story', ['--project', '1', '--type', 'USER_STORY', '--name', '@@home'], src);
    expect(literal.args['name']).toBe('@home');
    await expect(parse('create_story', ['--project', '1', '--type', 'USER_STORY', '--name', '@nope.md'], src)).rejects.toThrow('cannot read file nope.md');
  });

  it('allows stdin only once', async () => {
    await expect(
      parse('create_story', ['--project', '1', '--type', 'USER_STORY', '--name', '-', '--description', '-']),
    ).rejects.toThrow('only one flag can read stdin');
  });

  it('rejects unknown flags and duplicated aliases', async () => {
    await expect(parse('list_stories', ['--project', '1', '--colour', 'red'])).rejects.toThrow('unknown flag --colour for list_stories');
    await expect(parse('list_stories', ['--project', '1', '--project-id', '2'])).rejects.toThrow('are the same parameter');
  });

  it('takes a project key and falls back to the default project', async () => {
    expect((await parse('list_stories', ['--project', 'pay'])).args['projectId']).toBe('PAY');
    const withDefault = (argv: string[]) => parseToolArgs(tool('list_stories'), argv, 'list_stories', sources(), 'CRM');
    expect((await withDefault([])).args['projectId']).toBe('CRM');
    expect((await withDefault(['--project', '7'])).args['projectId']).toBe(7);
    const noProject = await parseToolArgs(tool('create_project'), ['--pkey', 'K', '--name', 'n', '--start-date', '2026-11-07', '--private-project'], 'p', sources(), 'CRM');
    expect(noProject.args).not.toHaveProperty('projectId');
  });

  it('takes a space instead of the default project', async () => {
    const id = { type: 'integer', format: 'int64' };
    const pages: Tool = { name: 'list_doc_pages', inputSchema: { type: 'object', properties: { projectId: id, spaceId: id } } };
    const withDefault = (argv: string[]) => parseToolArgs(pages, argv, 'list_doc_pages', sources(), 'CRM');
    expect((await withDefault([])).args).toEqual({ projectId: 'CRM' });
    expect((await withDefault(['--space', 'arch'])).args).toEqual({ spaceId: 'ARCH' });
    expect((await withDefault(['--space', '4'])).args).toEqual({ spaceId: 4 });
    await expect(withDefault(['--space', 'a-b'])).rejects.toThrow('--space expects a space id or key, got a-b');
  });

  it('separates global options from tool arguments', async () => {
    const { args, globals } = await parse('list_stories', ['--project', '1', '--fields', 'id,name', '-q', '--json']);
    expect(args).toEqual({ projectId: 1 });
    expect(globals).toMatchObject({ fields: ['id', 'name'], quiet: true, json: true });
  });
});
