// SPDX-License-Identifier: AGPL-3.0-only
export type TokenScope = 'kanop.mcp' | 'kanop.api' | 'kanop.scim';
export type TokenStatus = 'active' | 'expired' | 'revoked';
/** READ refuses every write with TOKEN_READ_ONLY; WRITE acts with all the owner's rights. */
export type TokenLevel = 'READ' | 'WRITE';

export const TOKEN_SCOPES: TokenScope[] = ['kanop.mcp', 'kanop.api', 'kanop.scim'];
export const TOKEN_EXPIRY_DAYS = [7, 30, 90, 365];
export const DEFAULT_TOKEN_EXPIRY_DAYS = 30;
export const TOKEN_NAME_MAX = 100;
export const TOKEN_LEVELS: readonly TokenLevel[] = ['WRITE', 'READ'];
/** The server refuses more projects on one token. */
export const TOKEN_PROJECTS_MAX = 100;

export interface TokenProject {
  id: number;
  pkey: string;
  name: string;
  archived: boolean;
}

export interface AccessToken {
  id: number;
  name: string;
  scopes: TokenScope[];
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revoked: boolean;
  level: TokenLevel;
  /** null: every project of the owner; otherwise the only projects it reaches (empty once they are all deleted). */
  projects: TokenProject[] | null;
}

export interface CreatedAccessToken extends AccessToken {
  token: string;
}

export interface CreateTokenRequest {
  name: string;
  expiresInDays: number;
  scopes: TokenScope[];
  level: TokenLevel;
  /** Empty: every project of the owner. */
  projectIds: number[];
}

export function tokenStatus(token: AccessToken, now: number = Date.now()): TokenStatus {
  if (token.revoked) {
    return 'revoked';
  }
  return Date.parse(token.expiresAt) <= now ? 'expired' : 'active';
}

/** `mcpUrl`: the absolute address of the MCP endpoint, base path included. */
export function mcpClientConfig(mcpUrl: string, token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        kanop: {
          type: 'http',
          url: mcpUrl,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  );
}
