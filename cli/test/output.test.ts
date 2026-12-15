// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { CliError } from '../src/errors.js';
import { render, resultData } from '../src/output.js';
import { json } from './fixtures.js';

const stories = [
  {
    id: 11, uid: 1, name: 'Login', description: 'long text', type: 'USER_STORY', state: 'SUGGESTED', rank: 1,
    effort: null, businessValue: 0, origin: 'x', creator: { id: 1, username: 'alice' }, suggestedAt: '2026-11-07T10:00:00Z',
  },
  {
    id: 12, uid: 2, name: 'Logout\tnow', description: '', type: 'DEFECT', state: 'ACCEPTED', rank: 2,
    effort: 3, businessValue: 5, origin: 'y', creator: { id: 2, username: 'bob' }, suggestedAt: '2026-11-07T10:00:00Z',
  },
];
const plain = { json: false, quiet: false, tty: false };

describe('result data', () => {
  it('parses JSON text content', () => {
    expect(resultData(json(stories))).toEqual(stories);
  });

  it('prefers structured content and unwraps result', () => {
    expect(resultData({ structuredContent: { result: [1, 2] }, content: [] })).toEqual([1, 2]);
  });

  it('keeps non JSON text as is', () => {
    expect(resultData({ content: [{ type: 'text', text: 'hello' }] })).toBe('hello');
  });

  it('turns error results into tool errors', () => {
    const error = (() => {
      try {
        resultData({ isError: true, content: [{ type: 'text', text: 'STORY_NOT_FOUND: Story 9 not found' }] });
      } catch (e) {
        return e as CliError;
      }
      return undefined;
    })();
    expect(error?.line()).toBe('STORY_NOT_FOUND: Story 9 not found');
    expect(error?.exitCode).toBe(1);
  });
});

describe('structured tool errors', () => {
  const line = (structuredContent: unknown, text = 'VALIDATION_ERROR') => {
    try {
      resultData({ isError: true, content: [{ type: 'text', text }], structuredContent });
    } catch (e) {
      return (e as CliError).line();
    }
    return '';
  };

  it('prints the message of the error body, which names the field and the limit', () => {
    const body = { code: 'VALIDATION_ERROR', message: 'name: at most 100 characters', fields: { name: 'at most 100 characters' } };
    expect(line(body)).toBe('VALIDATION_ERROR: name: at most 100 characters');
  });

  it('adds the fields the message does not name', () => {
    const body = { code: 'VALIDATION_ERROR', message: 'Validation failed', fields: { name: 'at most 100 characters', 'tags[1]': 'at most 50 characters' } };
    expect(line(body)).toBe('VALIDATION_ERROR: Validation failed (name: at most 100 characters, tags[1]: at most 50 characters)');
    expect(line({ code: 'VALIDATION_ERROR', fields: { name: 'must not be blank' } })).toBe('VALIDATION_ERROR: name: must not be blank');
  });

  it('falls back to the text when the structured content is not an error body', () => {
    expect(line({ result: 1 }, 'FORBIDDEN: Access denied')).toBe('FORBIDDEN: Access denied');
    expect(line(undefined, 'STORY_NOT_FOUND: Story 9 not found')).toBe('STORY_NOT_FOUND: Story 9 not found');
  });
});

describe('error codes without a message', () => {
  it('prints a generic text and the ids of the call', () => {
    const line = (text: string, args = {}) => {
      try {
        resultData({ isError: true, content: [{ type: 'text', text }] }, args);
      } catch (e) {
        return (e as CliError).line();
      }
      return '';
    };
    expect(line('SPRINT_NOT_FOUND', { projectId: 1, sprintId: 4, name: 'x' })).toBe('SPRINT_NOT_FOUND: Sprint not found (projectId=1, sprintId=4)');
    expect(line('FORBIDDEN')).toBe('FORBIDDEN: Forbidden');
    expect(line('some text')).toBe('TOOL_ERROR: some text');
  });
});

describe('render', () => {
  it('shows line breaks of multi-line values with a marker and keeps --json unchanged', () => {
    const rows = [{ id: 1, name: 'a\nb\r\n  c' }];
    expect(render(rows, plain)).toBe('id\tname\n1\ta ⏎ b ⏎ c');
    expect(render(rows[0], plain)).toBe('id\t1\nname\ta ⏎ b ⏎ c');
    expect(JSON.parse(render(rows, { ...plain, json: true }))).toEqual(rows);
  });

  it('rejects a field no row resolves and lists the top-level fields', () => {
    const run = (fields: string[], data: unknown = stories) => () => render(data, { ...plain, fields });
    expect(run(['feature.name'])).toThrow(/^unknown field feature\.name in --fields; available: id, uid, name, description,/);
    expect(run(['name.first'])).toThrow('unknown field name.first');
    expect(run(['creator.username', 'creator.nope'])).toThrow('unknown field creator.nope');
    expect(run(['nope'], stories[0])).toThrow('unknown field nope');
    expect(run(['id', 'creator.username'])).not.toThrow();
    expect(run(['effort.x'], [{ effort: null }])).not.toThrow();
  });

  it('prints TSV with default columns, skipping long text and timestamps', () => {
    expect(render(stories, plain)).toBe(
      [
        'id\tuid\tname\ttype\tstate\trank\teffort\tbusinessValue',
        '11\t1\tLogin\tUSER_STORY\tSUGGESTED\t1\t\t0',
        '12\t2\tLogout now\tDEFECT\tACCEPTED\t2\t3\t5',
      ].join('\n'),
    );
  });

  it('puts the reference right after the id', () => {
    const sprints = [{ id: 33, releaseId: 4, orderNumber: 25, index: 25, number: 25, ref: 'S25', goal: 'Colours' }];
    expect(render(sprints, plain).split('\n')).toEqual([
      'id\tref\treleaseId\torderNumber\tindex\tnumber\tgoal',
      '33\tS25\t4\t25\t25\t25\tColours',
    ]);
  });

  it('prints the chosen fields, nested ones included', () => {
    expect(render(stories, { ...plain, fields: ['id', 'creator.username', 'creator'] })).toBe(
      'id\tcreator.username\tcreator\n11\talice\talice\n12\tbob\tbob',
    );
  });

  it('aligns columns on a terminal', () => {
    expect(render([{ id: 1, name: 'a' }, { id: 100, name: 'b' }], { ...plain, tty: true })).toBe('id   name\n1    a\n100  b');
  });

  it('prints ids only when quiet', () => {
    expect(render(stories, { ...plain, quiet: true })).toBe('11\n12');
    expect(render({ done: true }, { ...plain, quiet: true })).toBe('');
  });

  it('prints compact JSON', () => {
    expect(render({ id: 1 }, { ...plain, json: true })).toBe('{"id":1}');
  });

  it('prints an object as key/value lines with nested tables', () => {
    const report = { sprintId: 4, roles: ['A', 'B'], days: [{ date: '2026-11-01', remaining: 5 }] };
    expect(render(report, plain)).toBe('sprintId\t4\nroles\tA,B\n\n# days\ndate\tremaining\n2026-11-01\t5');
  });

  it('truncates long default cells but not chosen fields', () => {
    const row = [{ id: 1, name: 'x'.repeat(100) }];
    expect(render(row, plain).split('\n')[1]).toHaveLength(2 + 60);
    expect(render(row, { ...plain, fields: ['name'] }).split('\n')[1]).toHaveLength(100);
  });
});
