// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { CliError, ExitCode, authError, usageError } from './errors.js';
import type { Runtime } from './runtime.js';

export interface StoredConfig {
  url?: string;
  token?: string;
  /** Default project, a key or a numeric id. */
  project?: string;
}

export interface Credentials {
  url: string;
  token: string;
}

export const DEFAULT_PROFILE = 'default';
const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

/**
 * The default profile stays at the top level of the file, so a config written before profiles
 * existed is read unchanged; named profiles live under `profiles`.
 */
interface ConfigFile extends StoredConfig {
  profiles?: Record<string, StoredConfig>;
}

export function checkProfileName(name: string): string {
  if (!PROFILE_NAME.test(name)) {
    throw usageError(`invalid profile name ${JSON.stringify(name)}: letters, digits, - and _, up to 32 characters`);
  }
  return name;
}

export function activeProfile(rt: Pick<Runtime, 'env' | 'profile'>): string {
  return checkProfileName(rt.profile ?? (rt.env['KANOP_PROFILE'] || DEFAULT_PROFILE));
}

function profileSuffix(rt: Pick<Runtime, 'env' | 'profile'>): string {
  const profile = activeProfile(rt);
  return profile === DEFAULT_PROFILE ? '' : ` --profile ${profile}`;
}

export function configDir(rt: Pick<Runtime, 'env' | 'platform' | 'home'>): string {
  if (rt.env['KANOP_CONFIG_DIR']) {
    return rt.env['KANOP_CONFIG_DIR'];
  }
  if (rt.platform === 'win32') {
    return join(rt.env['APPDATA'] || join(rt.home, 'AppData', 'Roaming'), 'kanop');
  }
  return join(rt.env['XDG_CONFIG_HOME'] || join(rt.home, '.config'), 'kanop');
}

export function cacheDir(rt: Pick<Runtime, 'env' | 'platform' | 'home'>): string {
  if (rt.env['KANOP_CACHE_DIR']) {
    return rt.env['KANOP_CACHE_DIR'];
  }
  if (rt.platform === 'win32') {
    return join(rt.env['LOCALAPPDATA'] || join(rt.home, 'AppData', 'Local'), 'kanop', 'cache');
  }
  if (rt.platform === 'darwin') {
    return join(rt.home, 'Library', 'Caches', 'kanop');
  }
  return join(rt.env['XDG_CACHE_HOME'] || join(rt.home, '.cache'), 'kanop');
}

export function configFile(rt: Pick<Runtime, 'env' | 'platform' | 'home'>): string {
  return join(configDir(rt), 'config.json');
}

function storedConfig(value: unknown): StoredConfig {
  if (typeof value !== 'object' || value === null) {
    return {};
  }
  const { url, token, project } = value as Record<string, unknown>;
  return {
    ...(typeof url === 'string' ? { url } : {}),
    ...(typeof token === 'string' ? { token } : {}),
    ...(typeof project === 'string' ? { project } : {}),
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A field of another type would be dropped, and lost, when the file is written back. */
function isStoredShape(value: unknown): value is Record<string, unknown> {
  return isObject(value) && ['url', 'token', 'project'].every((key) => value[key] === undefined || typeof value[key] === 'string');
}

function configError(message: string): CliError {
  return new CliError('CONFIG_ERROR', message, ExitCode.usage);
}

const errorCode = (error: unknown) => (error as { code?: unknown } | null)?.code;

/**
 * Only a missing file means "nothing stored yet". A file that cannot be read or understood is reported, and
 * since every write reads it first, it is never replaced by a config that would forget its other profiles.
 */
async function loadFile(rt: Runtime): Promise<ConfigFile> {
  let raw: string;
  try {
    raw = await readFile(configFile(rt), 'utf8');
  } catch (error) {
    if (errorCode(error) === 'ENOENT') {
      return {};
    }
    throw configError(`cannot read config file ${configFile(rt)} (${String(errorCode(error) ?? 'unknown error')})`);
  }
  const unreadable = configError(`unreadable config file ${configFile(rt)}; fix or remove it`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw unreadable;
  }
  if (!isStoredShape(parsed)) {
    throw unreadable;
  }
  const { profiles } = parsed;
  if (profiles !== undefined && !(isObject(profiles) && Object.values(profiles).every(isStoredShape))) {
    throw unreadable;
  }
  const named = profiles === undefined
    ? {}
    : Object.fromEntries(Object.entries(profiles).map(([name, value]) => [name, storedConfig(value)]));
  return { ...storedConfig(parsed), ...(Object.keys(named).length ? { profiles: named } : {}) };
}

/** The stored settings of the active profile. */
export async function loadConfig(rt: Runtime): Promise<StoredConfig> {
  const file = await loadFile(rt);
  const profile = activeProfile(rt);
  return profile === DEFAULT_PROFILE ? storedConfig(file) : (file.profiles && Object.hasOwn(file.profiles, profile) ? file.profiles[profile]! : {});
}

/** Profiles that hold a URL or a token, the default one first. */
export async function listProfiles(rt: Runtime): Promise<Array<{ name: string; config: StoredConfig }>> {
  const file = await loadFile(rt);
  const all = [{ name: DEFAULT_PROFILE, config: storedConfig(file) }, ...Object.entries(file.profiles ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, config]) => ({ name, config }))];
  return all.filter(({ config }) => config.url !== undefined || config.token !== undefined);
}

/**
 * Writes owner-only files (the config holds bearer tokens) whole: the content goes to a new 0600 file of the
 * same folder, flushed, then renamed over the target, so an interrupted write never leaves half a file.
 */
export async function writePrivateFile(dir: string, file: string, content: string) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temporary = join(dir, `.${basename(file)}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function writeConfigFile(rt: Runtime, file: ConfigFile): Promise<void> {
  const { profiles, ...defaults } = file;
  const named = Object.entries(profiles ?? {}).filter(([, config]) => Object.keys(config).length > 0);
  try {
    if (Object.keys(defaults).length === 0 && named.length === 0) {
      await rm(configFile(rt), { force: true });
      return;
    }
    const content = { ...defaults, ...(named.length ? { profiles: Object.fromEntries(named) } : {}) };
    await writePrivateFile(configDir(rt), configFile(rt), `${JSON.stringify(content, null, 2)}\n`);
  } catch (error) {
    throw configError(`cannot write config file ${configFile(rt)} (${String(errorCode(error) ?? 'unknown error')})`);
  }
}

/** Replaces the settings of the active profile, other profiles untouched. */
export async function saveConfig(rt: Runtime, config: StoredConfig): Promise<void> {
  const file = await loadFile(rt);
  const profile = activeProfile(rt);
  if (profile === DEFAULT_PROFILE) {
    await writeConfigFile(rt, { ...config, ...(file.profiles ? { profiles: file.profiles } : {}) });
    return;
  }
  await writeConfigFile(rt, { ...storedConfig(file), profiles: { ...file.profiles, [profile]: config } });
}

/** Forgets the active profile only. */
export async function deleteConfig(rt: Runtime): Promise<void> {
  await saveConfig(rt, {});
}

export function normalizeUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw usageError(`invalid URL ${value}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw usageError(`the URL must use http or https: ${value}`);
  }
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/+$/, '').replace(/\/mcp$/, '');
}

/** `URL` has already lowercased the host and written any IPv4 form (127.1, 2130706433) as four decimals. */
const LOOPBACK_IPV4 = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

export function isPlainHttpRemote(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  return protocol === 'http:' && hostname !== 'localhost' && hostname !== '[::1]' && !LOOPBACK_IPV4.test(hostname);
}

/** Tokens and passwords cross the network encrypted only; plain http stays on this machine unless the user opts in. */
export function checkTransport(rt: Pick<Runtime, 'env'>, url: string): void {
  if (isPlainHttpRemote(url) && rt.env['KANOP_INSECURE_HTTP'] !== '1') {
    throw authError(
      'PLAIN_HTTP',
      `refusing to send credentials over plain http to ${new URL(url).host}; use https, or set KANOP_INSECURE_HTTP=1 to allow it`,
    );
  }
}

/**
 * The server (`--url`, then KANOP_URL, then the profile) and the token it may receive. KANOP_TOKEN is chosen
 * together with its URL; a token from the config file only goes to the URL it was stored with, so a URL slipped
 * into a command or the environment (an injected agent, a repository's env file) cannot collect it.
 */
async function resolveTarget(rt: Runtime, flagUrl?: string): Promise<{ url: string; token?: string }> {
  const stored = await loadConfig(rt);
  const value = flagUrl ?? rt.env['KANOP_URL'] ?? stored.url;
  if (!value) {
    throw authError('NOT_LOGGED_IN', `no server URL; run kanop login --url <url> --token-stdin${profileSuffix(rt)} or set KANOP_URL`);
  }
  const url = normalizeUrl(value);
  checkTransport(rt, url);
  const envToken = rt.env['KANOP_TOKEN'];
  if (envToken) {
    return { url, token: envToken };
  }
  if (!stored.token || !stored.url) {
    return { url };
  }
  const bound = normalizeUrl(stored.url);
  if (bound !== url) {
    throw authError(
      'URL_MISMATCH',
      `the token of profile ${activeProfile(rt)} is only sent to ${bound}, not to ${url} (from ${flagUrl === undefined ? 'KANOP_URL' : '--url'}); `
        + `log in there with kanop login --url ${url} --profile <name>, or set KANOP_TOKEN for it`,
    );
  }
  return { url, token: stored.token };
}

/** Refuses a URL the stored token is not bound to, even when nothing would be sent (cached tool list). */
export async function resolveUrl(rt: Runtime, flagUrl?: string): Promise<string> {
  return (await resolveTarget(rt, flagUrl)).url;
}

/** `KANOP_PROJECT` first, then the project chosen with `kanop use`. */
export async function defaultProject(rt: Runtime): Promise<string | undefined> {
  return rt.env['KANOP_PROJECT'] || (await loadConfig(rt)).project;
}

export async function resolveCredentials(rt: Runtime, flagUrl?: string): Promise<Credentials> {
  const { url, token } = await resolveTarget(rt, flagUrl);
  if (!token) {
    throw authError('NOT_LOGGED_IN', `no token; run kanop login --token-stdin${profileSuffix(rt)} or set KANOP_TOKEN`);
  }
  return { url, token };
}
