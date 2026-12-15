// SPDX-License-Identifier: AGPL-3.0-only
import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cacheDir, configDir, configFile, normalizeUrl, resolveCredentials, saveConfig } from '../src/config.js';
import { fakeServer, testRuntime } from './fixtures.js';

describe('config location', () => {
  it('uses APPDATA on Windows and XDG elsewhere', () => {
    expect(configDir({ platform: 'win32', env: { APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, home: 'C:\\Users\\a' })).toMatch(/Roaming[\\/]kanop$/);
    expect(configDir({ platform: 'linux', env: {}, home: '/home/a' })).toMatch(/^[\\/]home[\\/]a[\\/]\.config[\\/]kanop$/);
    expect(configDir({ platform: 'linux', env: { XDG_CONFIG_HOME: '/x' }, home: '/home/a' })).toMatch(/^[\\/]x[\\/]kanop$/);
    expect(cacheDir({ platform: 'win32', env: { LOCALAPPDATA: 'L' }, home: 'H' })).toMatch(/^L[\\/]kanop[\\/]cache$/);
    expect(cacheDir({ platform: 'darwin', env: {}, home: '/Users/a' })).toMatch(/Library[\\/]Caches[\\/]kanop$/);
  });

  it('honours KANOP_CONFIG_DIR and KANOP_CACHE_DIR', () => {
    const env = { KANOP_CONFIG_DIR: '/tmp/c', KANOP_CACHE_DIR: '/tmp/k', APPDATA: 'A' };
    expect(configDir({ platform: 'win32', env, home: 'H' })).toBe('/tmp/c');
    expect(cacheDir({ platform: 'linux', env, home: 'H' })).toBe('/tmp/k');
  });
});

describe('credentials', () => {
  it('normalizes the server URL', () => {
    expect(normalizeUrl('https://kanop.example/mcp')).toBe('https://kanop.example');
    expect(normalizeUrl('http://localhost:8080/')).toBe('http://localhost:8080');
    expect(normalizeUrl('https://example.org/kanop/')).toBe('https://example.org/kanop');
    expect(normalizeUrl('https://example.org/kanop/mcp?x=1')).toBe('https://example.org/kanop');
    expect(() => normalizeUrl('ftp://x')).toThrow('http or https');
    expect(() => normalizeUrl('nope')).toThrow('invalid URL');
  });

  it('prefers the environment over the config file', async () => {
    const rt = testRuntime(fakeServer().fetch);
    await saveConfig(rt, { url: 'https://file.example', token: 'file-token' });
    expect(await resolveCredentials(rt)).toEqual({ url: 'https://kanop.test', token: 'secret-token' });
    delete rt.env['KANOP_URL'];
    delete rt.env['KANOP_TOKEN'];
    expect(await resolveCredentials(rt)).toEqual({ url: 'https://file.example', token: 'file-token' });
    expect(await resolveCredentials(rt, 'https://file.example/')).toEqual({ url: 'https://file.example', token: 'file-token' });
  });

  it('binds a stored token to the URL of its profile', async () => {
    const rt = testRuntime(fakeServer().fetch);
    await saveConfig(rt, { url: 'https://file.example', token: 'file-token' });
    delete rt.env['KANOP_TOKEN'];
    await expect(resolveCredentials(rt)).rejects.toThrow('only sent to https://file.example, not to https://kanop.test (from KANOP_URL)');
    delete rt.env['KANOP_URL'];
    await expect(resolveCredentials(rt, 'https://flag.example')).rejects.toThrow('only sent to https://file.example, not to https://flag.example (from --url)');
    rt.env['KANOP_TOKEN'] = 'env-token';
    expect(await resolveCredentials(rt, 'https://flag.example')).toEqual({ url: 'https://flag.example', token: 'env-token' });
  });

  it.skipIf(process.platform === 'win32')('restricts an existing config file to its owner', async () => {
    const rt = testRuntime(fakeServer().fetch);
    await saveConfig(rt, { url: 'https://a.example' });
    await saveConfig(rt, { url: 'https://a.example', token: 't' });
    expect(statSync(configFile(rt)).mode & 0o777).toBe(0o600);
  });
});
