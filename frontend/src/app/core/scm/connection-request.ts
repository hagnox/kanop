// SPDX-License-Identifier: AGPL-3.0-only
import {
  CreateScmConnectionRequest,
  PUBLIC_FORGE_URL,
  ScmConnection,
  ScmType,
  UpdateScmConnectionRequest,
} from '../../model/scm';

/** Typed value of a write-only field, trimmed; blank means "nothing typed". */
function typed(value: string): string | null {
  const text = value.trim();
  return text === '' ? null : text;
}

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/** Empty or the public forge's own address: the server's default instance (null). */
export function baseUrlRequest(type: ScmType, value: string): string | null {
  const text = typed(value);
  const url = text === null ? null : withoutTrailingSlash(text);
  return url === null || url === PUBLIC_FORGE_URL[type] ? null : url;
}

/** The base URL field of an existing connection: the public forge is shown as empty. */
export function baseUrlField(connection: Pick<ScmConnection, 'type' | 'baseUrl'>): string {
  return withoutTrailingSlash(connection.baseUrl) === PUBLIC_FORGE_URL[connection.type]
    ? ''
    : connection.baseUrl;
}

export interface ConnectionFormValue {
  type: ScmType;
  name: string;
  baseUrl: string;
  apiCredential: string;
  webhookSecret: string;
  /** Edit only: explicitly remove the stored API token. */
  removeCredential: boolean;
}

/** scheme://host[:port]/path as the server compares it: case-insensitive host, no default port. */
function canonicalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

/** True when the field names another address than the connection's (an unreadable one counts). */
export function baseUrlChanged(
  connection: Pick<ScmConnection, 'type' | 'baseUrl'>,
  field: string,
): boolean {
  const typedUrl =
    baseUrlRequest(connection.type, field) ?? PUBLIC_FORGE_URL[connection.type] ?? '';
  const next = canonicalUrl(typedUrl);
  return next === null || next !== canonicalUrl(connection.baseUrl);
}

/**
 * The server deletes the stored secrets when the address changes, unless the same request gives
 * them again: true when saving would lose one.
 */
export function secretsLostByAddress(
  connection: Pick<ScmConnection, 'type' | 'baseUrl' | 'hasApiCredential' | 'hasWebhookSecret'>,
  value: ConnectionFormValue,
): boolean {
  if (!baseUrlChanged(connection, value.baseUrl)) {
    return false;
  }
  const tokenLost =
    connection.hasApiCredential && !value.removeCredential && typed(value.apiCredential) === null;
  const secretLost = connection.hasWebhookSecret && typed(value.webhookSecret) === null;
  return tokenLost || secretLost;
}

export function createConnectionRequest(value: ConnectionFormValue): CreateScmConnectionRequest {
  return {
    type: value.type,
    name: value.name.trim(),
    baseUrl: baseUrlRequest(value.type, value.baseUrl),
    apiCredential: typed(value.apiCredential),
    webhookSecret: value.webhookSecret.trim(),
  };
}

/**
 * Edit semantics: a blank secret field keeps the stored value; the API token is removed only
 * through the explicit switch (an empty string for the server), which wins over a typed token.
 */
export function updateConnectionRequest(value: ConnectionFormValue): UpdateScmConnectionRequest {
  return {
    name: value.name.trim(),
    baseUrl: baseUrlRequest(value.type, value.baseUrl),
    apiCredential: value.removeCredential ? '' : typed(value.apiCredential),
    webhookSecret: typed(value.webhookSecret),
  };
}
