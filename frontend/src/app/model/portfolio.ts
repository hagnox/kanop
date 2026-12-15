// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

/** Business owners edit and delete the portfolio, stakeholders only read it. */
export type PortfolioRole = 'BUSINESS_OWNER' | 'STAKEHOLDER';

/** The roles in the order a business owner offers them: stakeholder first. */
export const PORTFOLIO_ROLES: readonly PortfolioRole[] = ['STAKEHOLDER', 'BUSINESS_OWNER'];

export type PortfolioFramework = 'DEFAULT' | 'SAFE';

export const PORTFOLIO_FRAMEWORKS: readonly PortfolioFramework[] = ['DEFAULT', 'SAFE'];

/** The server's limits (PortfolioRequest, PortfolioService). */
export const PORTFOLIO_NAME_MAX = 200;
export const PORTFOLIO_DESCRIPTION_MAX = 5000;
export const PORTFOLIO_PROJECT_MAX = 20;

export interface PortfolioProject {
  id: number;
  pkey: string;
  name: string;
}

/** A group of projects followed together; a project belongs to one portfolio at most. */
export interface Portfolio {
  id: number;
  fkey: string;
  name: string;
  description: string | null;
  framework: PortfolioFramework;
  /** The caller's role, null for an administrator who is not a member. */
  role: PortfolioRole | null;
  projects: PortfolioProject[];
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioMember {
  user: UserSummary;
  role: PortfolioRole;
}

export interface PortfolioRequest {
  fkey: string;
  name: string;
  description: string | null;
  framework: PortfolioFramework;
  projectIds: number[];
}

/**
 * NOT_ENOUGH_DATES: fewer than two projects have a release or sprint still to end. ALIGNED: they
 * all share the same dates, up to alignedUntil. MISALIGNED: misaligned lists the projects outside
 * the largest group sharing their dates.
 */
export interface PortfolioAlignment {
  status: 'NOT_ENOUGH_DATES' | 'ALIGNED' | 'MISALIGNED';
  alignedUntil: string | null;
  misaligned: PortfolioProject[];
}

/** donePoints: the velocity of a closed sprint, the points done so far in the current one. */
export interface PortfolioSprintPoints {
  sprintId: number;
  number: number;
  releaseName: string;
  state: 'IN_PROGRESS' | 'DONE';
  startDate: string;
  endDate: string;
  donePoints: number;
}

/** Closed and current sprints of each project, by start date; a Kanban project has none. */
export interface PortfolioProjectProgress extends PortfolioProject {
  sprints: PortfolioSprintPoints[];
}

export interface PortfolioProgress {
  projects: PortfolioProjectProgress[];
}
