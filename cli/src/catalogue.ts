// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'node:crypto';
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { cacheDir, writePrivateFile } from './config.js';
import type { Tool } from './mcp.js';
import type { Runtime } from './runtime.js';

const DEFAULT_TTL_SECONDS = 3600;

interface CacheEntry<T> {
  /** sha256 of the cache key: the key of the project map holds the token. */
  keyHash: string;
  fetchedAt: number;
  data: T;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** Only hashes of the key reach the disk, in the file name and in the entry, so no token is ever written. */
function cacheFile(rt: Runtime, kind: string, key: string): string {
  return join(cacheDir(rt), `${kind}-${sha256(key).slice(0, 16)}.json`);
}

function ttlMs(rt: Runtime): number {
  const seconds = Number(rt.env['KANOP_CACHE_TTL']);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_TTL_SECONDS) * 1000;
}

async function readFresh<T>(rt: Runtime, kind: string, key: string): Promise<T | undefined> {
  try {
    const entry = JSON.parse(await readFile(cacheFile(rt, kind, key), 'utf8')) as CacheEntry<T>;
    return entry.keyHash === sha256(key) && rt.now() - entry.fetchedAt < ttlMs(rt) ? entry.data : undefined;
  } catch {
    return undefined;
  }
}

async function store<T>(rt: Runtime, kind: string, key: string, data: T): Promise<void> {
  const entry: CacheEntry<T> = { keyHash: sha256(key), fetchedAt: rt.now(), data };
  await writePrivateFile(cacheDir(rt), cacheFile(rt, kind, key), JSON.stringify(entry));
}

async function cached<T>(rt: Runtime, kind: string, key: string, load: () => Promise<T>, refresh: boolean): Promise<T> {
  const hit = refresh ? undefined : await readFresh<T>(rt, kind, key);
  if (hit !== undefined) {
    return hit;
  }
  const data = await load();
  await store(rt, kind, key, data);
  return data;
}

export function storeCatalogue(rt: Runtime, url: string, tools: Tool[]): Promise<void> {
  return store(rt, 'tools', url, tools);
}

/** Tool catalogue of a server, from the cache while it is younger than the TTL. */
export function loadCatalogue(rt: Runtime, url: string, fetchTools: () => Promise<Tool[]>, refresh: boolean) {
  return cached(rt, 'tools', url, fetchTools, refresh);
}

/** Project keys (uppercase) to ids. Visible projects depend on the token, so the token is part of the key. */
export function loadProjectKeys(
  rt: Runtime,
  url: string,
  token: string,
  fetchKeys: () => Promise<Record<string, number>>,
  refresh: boolean,
) {
  return cached(rt, 'projects', `${url}\n${token}`, fetchKeys, refresh);
}

/** Removes every token-derived cache file (project maps); the tool lists depend on the URL only. */
export async function clearProjectKeys(rt: Runtime): Promise<void> {
  let names: string[];
  try {
    names = await readdir(cacheDir(rt));
  } catch {
    return;
  }
  await Promise.all(
    names.filter((name) => /^projects-[0-9a-f]+\.json$/.test(name)).map((name) => rm(join(cacheDir(rt), name), { force: true })),
  );
}
