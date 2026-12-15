// SPDX-License-Identifier: AGPL-3.0-only
import { loadProjectKeys } from './catalogue.js';
import type { Credentials } from './config.js';
import { CliError, ExitCode } from './errors.js';
import type { McpClient } from './mcp.js';
import { resultData } from './output.js';
import type { Runtime } from './runtime.js';

async function fetchProjectKeys(client: McpClient): Promise<Record<string, number>> {
  const keys: Record<string, number> = {};
  for (const scope of ['public', 'mine']) {
    const projects = resultData(await client.callTool('list_projects', { scope }));
    for (const project of Array.isArray(projects) ? projects : []) {
      const { pkey, id } = project as { pkey?: unknown; id?: unknown };
      if (typeof pkey === 'string' && typeof id === 'number') {
        keys[pkey.toUpperCase()] = id;
      }
    }
  }
  return keys;
}

/** Id of a documentation space key, read from the caller's spaces (they are few: no cache). */
export async function spaceIdOf(client: McpClient, key: string): Promise<number> {
  const spaces = resultData(await client.callTool('list_doc_spaces', {}));
  const space = (Array.isArray(spaces) ? spaces : []).find(
    (item) => typeof item === 'object' && item !== null && (item as { key?: unknown }).key === key,
  ) as { id?: unknown } | undefined;
  if (typeof space?.id !== 'number') {
    throw new CliError('DOC_SPACE_NOT_FOUND', `no documentation space with key ${key}`, ExitCode.tool);
  }
  return space.id;
}

/** Id of a project key, from the cached key map; a key missing from the cache reloads it once. */
export async function projectIdOf(
  rt: Runtime,
  client: McpClient,
  credentials: Credentials,
  key: string,
  refresh: boolean,
): Promise<number> {
  const load = (force: boolean) =>
    loadProjectKeys(rt, credentials.url, credentials.token, () => fetchProjectKeys(client), force);
  const id = (await load(refresh))[key] ?? (refresh ? undefined : (await load(true))[key]);
  if (id === undefined) {
    throw new CliError('PROJECT_NOT_FOUND', `no visible project with key ${key}`, ExitCode.tool);
  }
  return id;
}
