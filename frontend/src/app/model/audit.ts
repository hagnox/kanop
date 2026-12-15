// SPDX-License-Identifier: AGPL-3.0-only
import { ChangeSource } from './activity';

export const AUDIT_ACTIONS = [
  'SIGN_IN',
  'SIGN_OUT',
  'TOKEN_CREATED',
  'TOKEN_REVOKED',
  'TOKENS_REVOKED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_ENABLED',
  'USER_DISABLED',
  'USER_ACTIVATED',
  'ADMIN_GRANTED',
  'ADMIN_REVOKED',
  'PASSWORD_SET',
  'TEAM_MEMBER_SET',
  'TEAM_MEMBER_REMOVED',
  'TEAM_OWNER_CHANGED',
  'PROJECT_MEMBER_SET',
  'PROJECT_MEMBER_REMOVED',
  'SCRIPTS_RELOADED',
  'AUDIT_SETTINGS_UPDATED',
  'AUDIT_PURGED',
  'AUDIT_EXPORTED',
  'PROJECT_EXPORTED',
  'PROJECT_IMPORTED',
  'PROGRAMMATIC_ACCESS_TURNED_ON',
  'PROGRAMMATIC_ACCESS_TURNED_OFF',
  'ASSISTANT_SETTINGS_UPDATED',
  'ASSISTANT_CONSENT_GIVEN',
  'PORTFOLIO_MEMBER_SET',
  'PORTFOLIO_MEMBER_REMOVED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_OUTCOMES = ['SUCCESS', 'FAILURE'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export type AuditTargetType = 'USER' | 'TOKEN' | 'TEAM' | 'PROJECT' | 'SCRIPTS' | 'ACCESS' | 'ASSISTANT' | 'PORTFOLIO';

/** Backend `AuditEventDto`. */
export interface AuditEvent {
  id: number;
  occurredAt: string;
  actorId: number | null;
  actorName: string | null;
  action: AuditAction;
  outcome: AuditOutcome;
  targetType: AuditTargetType | null;
  targetId: number | null;
  targetLabel: string | null;
  detail: string | null;
  ipAddress: string | null;
  /** `ASSISTANT` when the user confirmed the change in the assistant; absent in older answers. */
  source?: ChangeSource | null;
}

/** Days are `yyyy-MM-dd`, both included, in the server's zone. */
export const AUDIT_EXPORT_FORMATS = ['CSV', 'JSON'] as const;
export type AuditExportFormat = (typeof AUDIT_EXPORT_FORMATS)[number];

/** How long the audit log keeps its events, in days. */
export interface AuditSettings {
  retentionDays: number;
}

export const AUDIT_RETENTION_MIN_DAYS = 30;
export const AUDIT_RETENTION_MAX_DAYS = 3650;

export interface AuditFilter {
  from: string | null;
  to: string | null;
  actor: string | null;
  action: AuditAction | null;
  outcome: AuditOutcome | null;
}
