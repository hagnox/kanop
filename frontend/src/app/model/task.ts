// SPDX-License-Identifier: AGPL-3.0-only
import { BadgeAppearance, progressStateIcon } from './backlog';
import { ProjectType, UserSummary } from './project';

export type TaskType = 'STORY' | 'RECURRENT' | 'URGENT';
export type TaskState = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type SprintTaskType = 'RECURRENT' | 'URGENT';

export const TASK_STATES: TaskState[] = ['TODO', 'IN_PROGRESS', 'DONE'];

export interface Task {
  id: number;
  uid: number;
  sprintId: number | null;
  storyId: number | null;
  type: TaskType;
  state: TaskState;
  rank: number;
  name: string;
  description: string | null;
  notes: string | null;
  estimation: number | null;
  initialEstimation: number | null;
  spent: number | null;
  blocked: boolean;
  color: string | null;
  responsible: UserSummary | null;
  creator: UserSummary | null;
  inProgressAt: string | null;
  doneAt: string | null;
  tags: string[];
  /** Scrum board column; null means the first column of the task state. */
  columnId: number | null;
  /** Repository of the template task it was generated from; read only. */
  repositoryId?: number | null;
  attachmentCount: number;
}

export interface TaskRequest {
  name: string;
  description: string;
  notes: string;
  estimation: number | null;
  color: string | null;
  type?: SprintTaskType;
  /** Omitted keeps the current tags. */
  tags?: string[];
}

export function taskStateAppearance(state: TaskState): BadgeAppearance {
  switch (state) {
    case 'IN_PROGRESS':
      return 'warning';
    case 'DONE':
      return 'positive';
    default:
      return 'neutral';
  }
}

export function taskStateIcon(state: TaskState): string {
  return progressStateIcon(state);
}

/** The open tasks of the current user in one project ("My tasks"). */
export interface MyProjectTasks {
  projectId: number;
  projectKey: string;
  projectName: string;
  projectType: ProjectType;
  archived: boolean;
  tasks: Task[];
}

/** The current user's tasks of the sprint in progress, for a daily meeting; null sprint without one. */
export interface DailyTasks {
  sprintId: number | null;
  days: number;
  inProgress: Task[];
  blocked: Task[];
  done: Task[];
  todo: Task[];
}
