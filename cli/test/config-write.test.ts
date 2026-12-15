// SPDX-License-Identifier: AGPL-3.0-only
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configFile, saveConfig } from '../src/config.js';
import { main } from '../src/main.js';
import { fakeServer, testRuntime } from './fixtures.js';

const fsState = vi.hoisted(() => ({ failRename: false, renames: [] as Array<[string, string]> }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    rename: async (from: string, to: string) => {
      fsState.renames.push([from, to]);
      if (fsState.failRename) {
        throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
      }
      return actual.rename(from, to);
    },
  };
});

afterEach(() => {
  fsState.failRename = false;
  fsState.renames.length = 0;
});

function loggedOut(stdin = 'new-token') {
  const rt = testRuntime(fakeServer().fetch, { readStdin: async () => stdin });
  delete rt.env['KANOP_URL'];
  delete rt.env['KANOP_TOKEN'];
  return rt;
}

describe('atomic config write', () => {
  it('renames a private temporary file of the same folder over the config', async () => {
    const rt = loggedOut();
    await saveConfig(rt, { url: 'https://kanop.test', token: 't' });
    expect(fsState.renames).toHaveLength(1);
    const [from, to] = fsState.renames[0]!;
    expect(to).toBe(configFile(rt));
    expect(dirname(from)).toBe(dirname(to));
    expect(from).not.toBe(to);
    if (process.platform !== 'win32') {
      expect(statSync(to).mode & 0o777).toBe(0o600);
    }
  });

  it('keeps the previous config whole and removes the temporary file when the rename fails', async () => {
    const rt = loggedOut();
    await saveConfig(rt, { url: 'https://kanop.test', token: 'old-token' });
    const before = readFileSync(configFile(rt), 'utf8');
    fsState.failRename = true;
    expect(await main(rt, ['login', '--url', 'https://kanop.test', '--token-stdin'])).toBe(2);
    expect(rt.err()).toBe(`CONFIG_ERROR: cannot write config file ${configFile(rt)} (EBUSY)\n`);
    expect(readFileSync(configFile(rt), 'utf8')).toBe(before);
    expect(readdirSync(dirname(configFile(rt)))).toEqual(['config.json']);
  });
});
