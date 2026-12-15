// SPDX-License-Identifier: AGPL-3.0-only
import { CliError, ExitCode } from './errors.js';
import type { RestClient } from './http.js';

const ADMIN_USERS = '/api/v1/admin/users';
const PAGE_SIZE = 100;

export interface UserRef {
  id: number;
  username: string;
}

interface UserPage {
  items: UserRef[];
  total: number;
}

function notFound(ref: string): CliError {
  return new CliError('USER_NOT_FOUND', `no user named ${ref}`, ExitCode.tool);
}

/**
 * Digits only is an id, read back so the caller can show whose account it is (the server answers
 * USER_NOT_FOUND for an unknown one). Otherwise the username is normalised like the server stores it
 * (trimmed, lower case) and must match exactly: the search behind it also matches parts of names and emails.
 */
export async function resolveUser(api: RestClient, ref: string): Promise<UserRef> {
  if (/^\d+$/.test(ref)) {
    const user = (await api.call('GET', `${ADMIN_USERS}/${ref}`)) as UserRef;
    return { id: user.id, username: user.username };
  }
  const wanted = ref.trim().toLowerCase();
  const matches: UserRef[] = [];
  for (let page = 0; ; page++) {
    const query = new URLSearchParams({ query: wanted, page: String(page), size: String(PAGE_SIZE) });
    const result = (await api.call('GET', `${ADMIN_USERS}?${query}`)) as UserPage;
    matches.push(...result.items.filter((user) => user.username === wanted));
    if ((page + 1) * PAGE_SIZE >= result.total || result.items.length === 0) {
      break;
    }
  }
  if (matches.length > 1) {
    throw new CliError('AMBIGUOUS_USER', `${matches.length} users named ${wanted} (ids ${matches.map((u) => u.id).join(', ')}); pass the id`, ExitCode.usage);
  }
  const [match] = matches;
  if (!match) {
    throw notFound(ref);
  }
  return { id: match.id, username: match.username };
}

export async function setPassword(api: RestClient, user: UserRef, password: string): Promise<void> {
  await api.call('PUT', `${ADMIN_USERS}/${user.id}/password`, { password });
}
