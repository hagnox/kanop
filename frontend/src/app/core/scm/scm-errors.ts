// SPDX-License-Identifier: AGPL-3.0-only
/** Where the error of a forge call is shown. */
export type ScmErrorTarget =
  'name' | 'baseUrl' | 'type' | 'path' | 'pattern' | 'branchTemplate' | 'webhookSecret' | 'section';

const TARGETS: Record<string, ScmErrorTarget> = {
  SCM_CONNECTION_NAME_TAKEN: 'name',
  SCM_BASE_URL_NOT_ALLOWED: 'baseUrl',
  SCM_TYPE_NOT_SUPPORTED: 'type',
  SCM_FORGE_REPOSITORY_NOT_FOUND: 'path',
  SCM_REPOSITORY_ALREADY_LINKED: 'path',
  SCM_FORGE_ACCESS_DENIED: 'path',
  SCM_FORGE_UNAVAILABLE: 'path',
  INVALID_REFERENCE_PATTERN: 'pattern',
  INVALID_BRANCH_TEMPLATE: 'branchTemplate',
  SCM_ENCRYPTION_KEY_MISSING: 'section',
  SCM_SECRET_UNREADABLE: 'section',
};

/** The field or block an error code belongs to; null for codes shown as a toast. */
export function scmErrorTarget(code: string): ScmErrorTarget | null {
  return TARGETS[code] ?? null;
}

/** Server validation field names of the connection, link and settings forms. */
const FIELD_TARGETS: Record<string, ScmErrorTarget> = {
  name: 'name',
  baseUrl: 'baseUrl',
  webhookSecret: 'webhookSecret',
  fullPath: 'path',
  storyPattern: 'pattern',
  taskPattern: 'pattern',
  branchTemplate: 'branchTemplate',
};

/** Target of the first server validation field we know, from `ApiError.fields`. */
export function scmFieldTarget(fields: Record<string, string> | undefined): ScmErrorTarget | null {
  const field = Object.keys(fields ?? {}).find((name) => name in FIELD_TARGETS);
  return field ? FIELD_TARGETS[field] : null;
}
