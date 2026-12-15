// SPDX-License-Identifier: AGPL-3.0-only
import type { EnabledApp } from './apps';
import type { TeamRole, TeamSummary } from './team';

export type ProjectRole = 'PRODUCT_OWNER' | 'SCRUM_MASTER' | 'TEAM_MEMBER' | 'STAKEHOLDER';

export type PlanningPokerType = 'FIBONACCI' | 'INTEGER';

export type ProjectType = 'SCRUM' | 'KANBAN';

export const PROJECT_TYPES: readonly ProjectType[] = ['SCRUM', 'KANBAN'];

/** The API always sends the type; a missing one (older payloads, fixtures) is a Scrum project. */
export function projectTypeOf(project: { type?: ProjectType } | null | undefined): ProjectType {
  return project?.type ?? 'SCRUM';
}

export type ProjectScope = 'mine' | 'public';

export interface UserSummary {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  /** Versioned URL of the user's photo, null (or absent) without photo: the avatar then shows initials. */
  photoUrl?: string | null;
}

export interface ProjectSummary {
  id: number;
  pkey: string;
  name: string;
  privateProject: boolean;
  archived: boolean;
  type?: ProjectType;
  myRoles: ProjectRole[];
  team: TeamSummary;
  /** In a portfolio (which one stays hidden); absent in older answers. */
  inPortfolio?: boolean;
}

export interface Project {
  id: number;
  pkey: string;
  name: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  privateProject: boolean;
  archived: boolean;
  planningPoker: PlanningPokerType;
  type?: ProjectType;
  /** The owner of the project's team. */
  owner: UserSummary;
  myRoles: ProjectRole[];
  /** True when the caller owns the project's team. */
  owned: boolean;
  team: TeamSummary;
  /** The apps enabled in the project (absent in older fixtures). */
  apps?: EnabledApp[];
}

export interface CreateProjectRequest {
  pkey: string;
  name: string;
  description: string;
  startDate: string;
  privateProject: boolean;
  planningPoker: PlanningPokerType;
  type: ProjectType;
  /** A team the caller owns; absent: a new team named after the project, owned by the caller. */
  teamId?: number;
}

export type UpdateProjectRequest = Omit<CreateProjectRequest, 'pkey' | 'teamId'>;

/**
 * Backend `MemberDto`: `roles` merges the project roles (PO, SH) and the team role (SM, TM); the
 * team owner has PO + SM. `teamRole` is the user's row in the project's team, null outside it.
 */
export interface Member {
  user: UserSummary;
  roles: ProjectRole[];
  source?: string | null;
  teamRole: TeamRole | null;
  owner: boolean;
}

export const PROJECT_KEY_PATTERN = /^[A-Z0-9]*[A-Z][A-Z0-9]*$/;

export type RoleSet = 'PO' | 'SM' | 'TM' | 'SH' | 'PO_SM';

const ROLE_SETS: Record<RoleSet, ProjectRole[]> = {
  PO: ['PRODUCT_OWNER'],
  SM: ['SCRUM_MASTER'],
  TM: ['TEAM_MEMBER'],
  SH: ['STAKEHOLDER'],
  PO_SM: ['PRODUCT_OWNER', 'SCRUM_MASTER'],
};

export function rolesOfSet(set: RoleSet): ProjectRole[] {
  return [...ROLE_SETS[set]];
}

export function roleSetOf(roles: readonly ProjectRole[]): RoleSet | null {
  const key = (Object.keys(ROLE_SETS) as RoleSet[]).find((set) => {
    const expected = ROLE_SETS[set];
    return expected.length === roles.length && expected.every((role) => roles.includes(role));
  });
  return key ?? null;
}

/** Roles held on the project itself; Scrum Master and Team member are rows of its team. */
const PROJECT_ONLY_ROLES: readonly ProjectRole[] = ['PRODUCT_OWNER', 'STAKEHOLDER'];

export function projectRolesOf(roles: readonly ProjectRole[]): ProjectRole[] {
  return roles.filter((role) => PROJECT_ONLY_ROLES.includes(role));
}

/** The team role a role set writes on the project's team, null for PO or SH alone. */
export function teamRoleOfSet(set: RoleSet): TeamRole | null {
  const roles = ROLE_SETS[set];
  if (roles.includes('SCRUM_MASTER')) {
    return 'SCRUM_MASTER';
  }
  return roles.includes('TEAM_MEMBER') ? 'TEAM_MEMBER' : null;
}

export function allowedRoleSets(privateProject: boolean): RoleSet[] {
  const sets: RoleSet[] = ['PO', 'SM', 'TM', 'PO_SM'];
  return privateProject ? [...sets, 'SH'] : sets;
}

/** Preferences of a project; timeZone null = the server's zone, which effectiveTimeZone then shows. */
export interface ProjectPreferences {
  noEstimation: boolean;
  autoDoneStory: boolean;
  assignOnCreateTask: boolean;
  assignOnBeginTask: boolean;
  urgentTaskLimit: number;
  sprintDurationDays: number;
  timeZone: string | null;
  effectiveTimeZone: string;
  displayUrgentTasks: boolean;
  displayRecurrentTasks: boolean;
}

/** Partial update: an omitted field keeps its value; timeZone '' goes back to the server's zone. */
export type ProjectPreferencesUpdate = Partial<Omit<ProjectPreferences, 'effectiveTimeZone'>>;
