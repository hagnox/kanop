// SPDX-License-Identifier: AGPL-3.0-only
import type { UserSummary } from './project';

export type TeamRole = 'SCRUM_MASTER' | 'TEAM_MEMBER';

export const TEAM_ROLES: readonly TeamRole[] = ['SCRUM_MASTER', 'TEAM_MEMBER'];

/** Backend `TeamSummaryDto`, carried by projects. */
export interface TeamSummary {
  id: number;
  name: string;
}

/** Backend `TeamProjectDto`. */
export interface TeamProject {
  id: number;
  pkey: string;
  name: string;
  archived: boolean;
}

/** Backend `TeamMemberDto`; `source` names the mapping managing the row, null when edited by hand. */
export interface TeamMember {
  user: UserSummary;
  role: TeamRole;
  source: string | null;
}

/**
 * Backend `TeamDto`. `velocity` is the average velocity of the last three closed sprints of the
 * team's projects, null before the first. `GET /projects/{id}/team` answers readers outside the
 * team (Product Owners, stakeholders, visitors) with a reduced view: no members, no velocity, and
 * only the projects they can read.
 */
export interface Team {
  id: number;
  name: string;
  description: string | null;
  owner: UserSummary;
  velocity: number | null;
  projects: TeamProject[];
  members: TeamMember[];
}

export interface TeamRequest {
  name: string;
  description: string | null;
}

export const TEAM_NAME_MAX_LENGTH = 255;
export const TEAM_DESCRIPTION_MAX_LENGTH = 1000;
