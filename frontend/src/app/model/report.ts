// SPDX-License-Identifier: AGPL-3.0-only
import { ReleaseState, SprintState } from './planning';

export interface SprintReportDay {
  date: string;
  remaining: number | null;
  ideal: number | null;
  spent: number | null;
  tasks: number | null;
  doneTasks: number | null;
  stories: number | null;
  doneStories: number | null;
  points: number | null;
  donePoints: number | null;
}

export interface SprintReport {
  sprintId: number;
  state: SprintState;
  startDate: string;
  endDate: string;
  baseline: number | null;
  days: SprintReportDay[];
}

export interface ReleaseReportSprint {
  sprintId: number;
  orderNumber: number;
  /** Number in the project, shown as "Sprint N". */
  number: number;
  goal: string | null;
  state: SprintState;
  startDate: string;
  endDate: string;
  capacity: number | null;
  velocity: number | null;
  scopePoints: number | null;
  donePointsCumulative: number | null;
}

export interface ReleaseReport {
  releaseId: number;
  state: ReleaseState;
  sprints: ReleaseReportSprint[];
}

export interface KanbanMetricsWeek {
  weekStart: string;
  throughput: number;
  cycleTimeMedian: number | null;
  cycleTimeP85: number | null;
}

export interface KanbanMetricsStory {
  storyId: number;
  uid: number;
  name: string;
  inProgressAt: string | null;
  doneAt: string;
  cycleTime: number | null;
}

/** Stories finished between two dates (inclusive), overall and per week; cycle times in days. */
export interface KanbanMetrics {
  from: string;
  to: string;
  throughput: number;
  cycleTimeMedian: number | null;
  cycleTimeP85: number | null;
  weeks: KanbanMetricsWeek[];
  stories: KanbanMetricsStory[];
}

/** A feature's share of done stories, by count. */
export interface ParkingLotFeature {
  featureId: number;
  uid: number;
  name: string;
  color: string;
  stories: number;
  doneStories: number;
  percent: number;
}

/** Least complete feature first; `releaseId` is null for the whole project. */
export interface ParkingLot {
  releaseId: number | null;
  features: ParkingLotFeature[];
}

export interface ProjectVelocitySprint {
  sprintId: number;
  /** Number in the project, shown as "Sprint N". */
  number: number;
  releaseId: number;
  releaseName: string;
  goal: string | null;
  startDate: string;
  endDate: string;
  capacity: number | null;
  velocity: number;
}

/** Closed sprints of every release, in order. */
export interface ProjectVelocity {
  sprints: ProjectVelocitySprint[];
}

/** START: the release began; CLOSE: a sprint closed; LIVE: the sprint in progress, counted now. */
export type CumulativeFlowKind = 'START' | 'CLOSE' | 'LIVE';

/** Stories of the whole project in each state at one moment. */
export interface CumulativeFlowPoint {
  kind: CumulativeFlowKind;
  sprintId: number;
  sprintNumber: number;
  releaseId: number;
  releaseName: string;
  takenAt: string;
  suggested: number;
  accepted: number;
  estimated: number;
  planned: number;
  inProgress: number;
  done: number;
}

/** Points in time order, release after release; `releaseId` is null for the whole project. */
export interface CumulativeFlow {
  releaseId: number | null;
  points: CumulativeFlowPoint[];
}
