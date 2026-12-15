// SPDX-License-Identifier: AGPL-3.0-only
/** The instance switches for access from outside the browser (PA.1). */
export type AccessSwitch = 'personalTokens' | 'mcp';

export const ACCESS_SWITCHES: readonly AccessSwitch[] = ['personalTokens', 'mcp'];

export interface ProgrammaticAccess {
  personalTokensEnabled: boolean;
  /** Configuration property forcing the switch off, or null. */
  personalTokensLockedBy: string | null;
  mcpEnabled: boolean;
  mcpLockedBy: string | null;
  /** Active tokens that stop working while personal tokens are off. */
  activePersonalTokens: number;
  /** Active tokens holding kanop.mcp. */
  activeMcpTokens: number;
}

/** What any signed-in user may know of the switches. */
export type ProgrammaticAccessState = Pick<
  ProgrammaticAccess,
  'personalTokensEnabled' | 'mcpEnabled'
>;

export interface ProgrammaticAccessUpdate {
  personalTokensEnabled: boolean;
  mcpEnabled: boolean;
}

export function accessEnabled(access: ProgrammaticAccess, which: AccessSwitch): boolean {
  return which === 'personalTokens' ? access.personalTokensEnabled : access.mcpEnabled;
}

export function accessLockedBy(access: ProgrammaticAccess, which: AccessSwitch): string | null {
  return which === 'personalTokens' ? access.personalTokensLockedBy : access.mcpLockedBy;
}

export function activeTokens(access: ProgrammaticAccess, which: AccessSwitch): number {
  return which === 'personalTokens' ? access.activePersonalTokens : access.activeMcpTokens;
}

/** The request that sets one switch and keeps the other. */
export function accessUpdate(
  access: ProgrammaticAccess,
  which: AccessSwitch,
  enabled: boolean,
): ProgrammaticAccessUpdate {
  return {
    personalTokensEnabled: which === 'personalTokens' ? enabled : access.personalTokensEnabled,
    mcpEnabled: which === 'mcp' ? enabled : access.mcpEnabled,
  };
}
