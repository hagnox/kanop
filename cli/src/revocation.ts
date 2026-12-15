// SPDX-License-Identifier: AGPL-3.0-only
import { checkTransport, normalizeUrl, type StoredConfig } from './config.js';
import { CliError } from './errors.js';
import { McpClient } from './mcp.js';
import { resultData } from './output.js';
import type { Runtime } from './runtime.js';

/** Server tool revoking the token that calls it, and nothing else. */
export const REVOKE_TOOL = 'revoke_current_token';

type Outcome = { kind: 'revoked' } | { kind: 'invalid' } | { kind: 'failed'; reason: string };

/** The token revokes itself on the server it is bound to, through the same checks as any other call. */
async function revoke(rt: Runtime, url: string, token: string): Promise<Outcome> {
  try {
    const target = normalizeUrl(url);
    checkTransport(rt, target);
    resultData(await new McpClient(target, token, rt.fetch).callTool(REVOKE_TOOL, {}));
    return { kind: 'revoked' };
  } catch (error) {
    if (error instanceof CliError && error.code === 'UNAUTHORIZED') {
      return { kind: 'invalid' };
    }
    return { kind: 'failed', reason: error instanceof CliError ? error.line() : String(error) };
  }
}

/**
 * Revokes the token a profile holds before it is forgotten or replaced, and returns the text to append to the
 * success line. A failure is a warning only: the local copy goes anyway, and the user is told where to finish.
 */
export async function revokeStoredToken(rt: Runtime, stored: StoredConfig, what: 'token' | 'previous token'): Promise<string> {
  if (!stored.url || !stored.token) {
    return '';
  }
  const outcome = await revoke(rt, stored.url, stored.token);
  switch (outcome.kind) {
    case 'revoked':
      return `; the ${what} is revoked on the server`;
    case 'invalid':
      return `; the ${what} was no longer valid`;
    case 'failed':
      rt.stderr(`WARNING: the ${what} was not revoked on the server (${outcome.reason}); revoke it in Settings > My account > Access tokens\n`);
      return '';
  }
}
