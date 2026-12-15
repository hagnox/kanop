// SPDX-License-Identifier: AGPL-3.0-only
/** What `GET /api/v1/oauth/consent` answers. openid is never listed: the server adds it to an approval. */
export interface OAuthConsent {
  clientId: string;
  clientName: string;
  /** Scopes the user approves now. */
  scopes: string[];
  /** Scopes the user approved for this client before. */
  approvedScopes: string[];
}

/** Translation key describing each scope Kanop knows; any other scope is shown by its name. */
export const SCOPE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  profile: 'consent.scope.profile',
  'kanop.mcp': 'consent.scope.mcp',
  'kanop.api': 'consent.scope.api',
};
