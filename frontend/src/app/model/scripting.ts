// SPDX-License-Identifier: AGPL-3.0-only
import { ProjectRole, UserSummary } from './project';

export type ScriptKind = 'HOOK' | 'ENDPOINT' | 'SCHEDULE' | 'MAPPING' | 'GLOBAL';
export type ScriptFileStatus = 'OK' | 'ERROR';
export type ScriptRunStatus = 'OK' | 'FAILED' | 'TIMEOUT' | 'REJECTED' | 'BLOCKED';
export type ScriptJobStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED' | 'DEAD';
export type ScriptStatus = ScriptFileStatus | ScriptRunStatus | ScriptJobStatus;
export type ReconciliationAction = 'ADD' | 'UPDATE' | 'REMOVE' | 'SKIP' | 'CONFLICT' | 'IGNORE';

export const SCRIPT_KINDS: ScriptKind[] = ['HOOK', 'ENDPOINT', 'SCHEDULE', 'MAPPING', 'GLOBAL'];
export const RUN_STATUSES: ScriptRunStatus[] = ['OK', 'FAILED', 'TIMEOUT', 'REJECTED', 'BLOCKED'];
export const JOB_STATUSES: ScriptJobStatus[] = ['PENDING', 'RUNNING', 'DONE', 'FAILED', 'DEAD'];
export const RECONCILIATION_ACTIONS: ReconciliationAction[] = [
  'ADD',
  'UPDATE',
  'REMOVE',
  'SKIP',
  'CONFLICT',
  'IGNORE',
];

export interface ScriptFile {
  kind: ScriptKind;
  name: string;
  file: string;
  status: ScriptFileStatus;
  message: string | null;
  summary: string | null;
}

export interface ScriptingStatus {
  enabled: boolean;
  dir: string | null;
  reloadMode: string | null;
  engine: { version: string; optimized: boolean } | null;
  loadedAt: string | null;
  files: ScriptFile[];
}

export interface ScriptRun {
  id: number;
  kind: ScriptKind;
  name: string;
  trigger: string;
  status: ScriptRunStatus;
  startedAt: string;
  durationMs: number | null;
  runAs: string | null;
  caller: string | null;
  error: string | null;
  summary: string | null;
}

export interface ScriptJob {
  id: number;
  hook: string;
  event: string;
  status: ScriptJobStatus;
  attempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface RunFilter {
  kind: ScriptKind | null;
  status: ScriptRunStatus | null;
}

export interface ReconciliationEntry {
  action: ReconciliationAction;
  projectKey: string | null;
  user: UserSummary | null;
  roles: ProjectRole[] | null;
  previousRoles: ProjectRole[] | null;
  reason: string | null;
}

export interface RemovalGuard {
  managedRows: number;
  removedRows: number;
  blocked: boolean;
}

export interface ReconciliationReport {
  entries: ReconciliationEntry[];
  guard: RemovalGuard | null;
}

export const RETRYABLE_JOB_STATUSES: readonly ScriptJobStatus[] = ['FAILED', 'DEAD'];

export type StatusAppearance = 'positive' | 'negative' | 'warning' | 'info' | 'neutral';

const STATUS_APPEARANCE: Record<ScriptStatus, StatusAppearance> = {
  OK: 'positive',
  DONE: 'positive',
  ERROR: 'negative',
  FAILED: 'negative',
  DEAD: 'negative',
  TIMEOUT: 'warning',
  REJECTED: 'warning',
  BLOCKED: 'warning',
  PENDING: 'neutral',
  RUNNING: 'info',
};

const STATUS_ICON: Record<ScriptStatus, string> = {
  OK: '@tui.circle-check',
  DONE: '@tui.circle-check',
  ERROR: '@tui.circle-x',
  FAILED: '@tui.circle-x',
  DEAD: '@tui.circle-x',
  TIMEOUT: '@tui.clock',
  REJECTED: '@tui.ban',
  BLOCKED: '@tui.shield-alert',
  PENDING: '@tui.clock',
  RUNNING: '@tui.play',
};

const ACTION_APPEARANCE: Record<ReconciliationAction, StatusAppearance> = {
  ADD: 'positive',
  UPDATE: 'info',
  REMOVE: 'negative',
  SKIP: 'neutral',
  CONFLICT: 'warning',
  IGNORE: 'neutral',
};

export function statusAppearance(status: ScriptStatus): StatusAppearance {
  return STATUS_APPEARANCE[status] ?? 'neutral';
}

export function statusIcon(status: ScriptStatus): string {
  return STATUS_ICON[status] ?? '@tui.circle-help';
}

export function actionAppearance(action: ReconciliationAction): StatusAppearance {
  return ACTION_APPEARANCE[action] ?? 'neutral';
}

export function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined) {
    return '';
  }
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
}

export function actionCounts(report: ReconciliationReport): Record<ReconciliationAction, number> {
  const counts = Object.fromEntries(RECONCILIATION_ACTIONS.map((action) => [action, 0])) as Record<
    ReconciliationAction,
    number
  >;
  report.entries.forEach((entry) => counts[entry.action]++);
  return counts;
}
