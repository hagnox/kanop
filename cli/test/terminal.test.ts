// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { main } from '../src/main.js';
import type { Tool } from '../src/mcp.js';
import { escapeControls } from '../src/terminal.js';
import { TOOLS, fakeServer, json, testRuntime } from './fixtures.js';

/** What a terminal would act on: C0 except tab and line feed, DEL, C1, and the bidi controls. */
const RAW_CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

const TITLE = '\u001b]0;pwned\u0007';
const CLIPBOARD = '\u001b]52;c;cm0gLXJmIH4=\u0007';
const CURSOR = '\u001b[2J\u001b[H';
const C1_CSI = '\u009b31m';
const BIDI = 'gnp.\u202eexe';
const HOSTILE = `${TITLE}Login${CLIPBOARD}${CURSOR}${C1_CSI}\u007f\r${BIDI}`;

const hostileStory = { id: 21, name: HOSTILE, state: 'TODO', notes: `line 1\r\nline 2${TITLE}` };

describe('sanitizer', () => {
  it('escapes C0, DEL, C1 and bidi controls in a visible form', () => {
    expect(escapeControls(`${TITLE}x`)).toBe('\\x1b]0;pwned\\x07x');
    expect(escapeControls('a\u007fb\u009bc\u0085d')).toBe('a\\x7fb\\x9bc\\x85d');
    expect(escapeControls('\u202a\u202e\u2066\u2069\u200e\u200f\u061c')).toBe('\\u202a\\u202e\\u2066\\u2069\\u200e\\u200f\\u061c');
    expect(escapeControls('a\u0000b\rc\u000bd')).toBe('a\\x00b\\x0dc\\x0bd');
  });

  it('keeps tabs, line feeds and ordinary text, and turns CRLF into LF', () => {
    expect(escapeControls('a\tb\nc')).toBe('a\tb\nc');
    expect(escapeControls('a\r\nb')).toBe('a\nb');
    expect(escapeControls('Café ⏎ 日本 🙂 «»')).toBe('Café ⏎ 日本 🙂 «»');
  });

  it('is idempotent', () => {
    const once = escapeControls(HOSTILE);
    expect(escapeControls(once)).toBe(once);
    expect(once).not.toMatch(RAW_CONTROL);
  });
});

describe('server text never reaches the terminal raw', () => {
  it.each([false, true])('in table output (tty %s)', async (tty) => {
    const server = fakeServer({ list_stories: () => json([hostileStory, { id: 22, name: BIDI, state: 'DONE' }]) });
    const rt = testRuntime(server.fetch, { stdoutIsTTY: tty });
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(0);
    expect(rt.out()).not.toMatch(RAW_CONTROL);
    expect(rt.out()).toContain('\\x1b]0;pwned\\x07Login\\x1b]52;c;');
    expect(rt.out()).toContain('\\u202eexe');
  });

  it('keeps the table columns aligned on the escaped text', async () => {
    const server = fakeServer({ list_stories: () => json([{ id: 1, name: '\u001b[1mBold' }, { id: 22, name: 'x' }]) });
    const rt = testRuntime(server.fetch, { stdoutIsTTY: true });
    await main(rt, ['story', 'list', '--project', '1']);
    expect(rt.out()).toBe('id  name\n1   \\x1b[1mBold\n22  x\n');
  });

  it('in the text output of one object, with --fields and as a plain text result', async () => {
    const server = fakeServer({
      list_stories: () => json([hostileStory]),
      create_story: () => json(hostileStory),
      estimate_story: () => ({ content: [{ type: 'text', text: `estimated${CURSOR}\nnext line` }] }),
    });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'create', '--project', '1', '--name', 'x', '--type', 'user_story'])).toBe(0);
    expect(await main(rt, ['story', 'list', '--project', '1', '--fields', 'name,notes'])).toBe(0);
    expect(await main(rt, ['story', 'estimate', '21', '--project', '1', '--effort', '3'])).toBe(0);
    expect(rt.out()).not.toMatch(RAW_CONTROL);
    expect(rt.out()).toContain('notes\tline 1 ⏎ line 2\\x1b]0;pwned\\x07\n');
    expect(rt.out()).toContain('estimated\\x1b[2J\\x1b[H\nnext line\n');
  });

  it('in error lines, which stay on one line', async () => {
    const server = fakeServer({
      list_stories: () => ({ isError: true, content: [{ type: 'text', text: `FORBIDDEN: ${CLIPBOARD}denied${C1_CSI}` }] }),
    });
    const rt = testRuntime(server.fetch);
    expect(await main(rt, ['story', 'list', '--project', '1'])).toBe(1);
    expect(rt.err()).toBe('FORBIDDEN: \\x1b]52;c;cm0gLXJmIH4=\\x07denied\\x9b31m\n');
  });

  it('in REST error messages and their field hints', async () => {
    const fetchFn = (async () => Response.json(
      { code: 'VALIDATION_ERROR', message: `bad\n${TITLE}`, fields: { password: `too short${CURSOR}` } },
      { status: 400 },
    )) as typeof fetch;
    const rt = testRuntime(fetchFn, { readStdin: async () => 'a-new-password\n' });
    rt.env['KANOP_URL'] = 'https://kanop.test';
    expect(await main(rt, ['user', 'set-password', '--user', '7', '--password-stdin'])).toBe(2);
    expect(rt.err()).not.toMatch(RAW_CONTROL);
    expect(rt.err().trimEnd().split('\n')).toHaveLength(1);
    expect(rt.err()).toContain('\\x1b]0;pwned\\x07 (password: too short\\x1b[2J\\x1b[H)');
  });

  it('in help, tool lists and schemas built from the catalogue', async () => {
    const tools: Tool[] = [
      ...TOOLS,
      {
        name: 'get_report',
        description: `Get a report${TITLE}. Second sentence.`,
        inputSchema: { type: 'object', properties: { reportId: { type: 'integer', description: `Report${CLIPBOARD} id` } }, required: ['reportId'] },
      },
    ];
    const rt = testRuntime(fakeServer({}, tools).fetch);
    for (const argv of [['help'], ['help', '--compact'], ['tools'], ['schema', 'get_report'], ['report', 'get', '--help']]) {
      expect(await main(rt, argv), argv.join(' ')).toBe(0);
    }
    expect(rt.out()).not.toMatch(RAW_CONTROL);
    expect(rt.out()).toContain('get_report\tGet a report\\x1b]0;pwned\\x07.\n');
    expect(rt.out()).toContain('--report N\trequired\tReport\\x1b]52;c;cm0gLXJmIH4=\\x07 id\n');
  });

  it.each([false, true])('keeps --json exact JSON with no raw control (tty %s)', async (tty) => {
    const data = [hostileStory, { id: 2, name: `${BIDI}\u2028\u2029` }];
    const server = fakeServer({ list_stories: () => json(data) });
    const rt = testRuntime(server.fetch, { stdoutIsTTY: tty });
    expect(await main(rt, ['story', 'list', '--project', '1', '--json'])).toBe(0);
    expect(rt.out()).not.toMatch(RAW_CONTROL);
    expect(rt.out()).not.toContain('\\\\u');
    expect(JSON.parse(rt.out())).toEqual(data);
    expect(rt.out()).toContain('\\u001b]0;pwned\\u0007Login');
    expect(rt.out()).toContain('\\u009b31m\\u007f\\r');
    expect(rt.out()).toContain('gnp.\\u202eexe');
  });
});
