// SPDX-License-Identifier: AGPL-3.0-only
import { backlogLink } from '../backlog/backlog-link';

/** Router link of the printable cards of a sprint (`S7`). */
export function sprintPrintLink(pkey: string, sprintRef: string): string[] {
  return ['/projects', pkey, 'planning', 'sprints', sprintRef, 'print'];
}

/** Router link of the printable cards of the backlog. */
export function backlogPrintLink(pkey: string): (string | number)[] {
  return [...backlogLink(pkey).commands, 'print'];
}
