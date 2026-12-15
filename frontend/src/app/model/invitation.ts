// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

/** Who receives the invitation: a project (PRODUCT_OWNER, STAKEHOLDER) or a team (SCRUM_MASTER, TEAM_MEMBER). */
export type InvitationScope = 'project' | 'team' | 'portfolio';

export interface Invitation {
  id: number;
  email: string;
  role: string;
  projectId: number | null;
  teamId: number | null;
  portfolioId: number | null;
  invitedBy: UserSummary | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

/** link: only when the server has no mail server (mailSent false), to pass on by hand. */
export interface InvitationSent {
  invitation: Invitation;
  mailSent: boolean;
  link: string | null;
}

export interface InvitationPreview {
  email: string;
  targetType: 'PROJECT' | 'TEAM' | 'PORTFOLIO';
  targetName: string;
  role: string;
  invitedBy: string | null;
  expiresAt: string;
  /** The link was not mailed: an administrator activates the account created with it. */
  approvalNeeded: boolean;
}
