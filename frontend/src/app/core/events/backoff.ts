// SPDX-License-Identifier: AGPL-3.0-only
export const BACKOFF_BASE_MS = 1000;
export const BACKOFF_MAX_MS = 30_000;

/**
 * Delay before reconnection attempt `attempt` (0 for the first retry): exponential, capped, with
 * "equal jitter" (between half and all of the step) so the tabs of many users do not reconnect
 * in step after a server restart.
 */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const step = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** attempt);
  return Math.round(step / 2 + random() * (step / 2));
}
