// SPDX-License-Identifier: AGPL-3.0-only
import { StoryType } from './backlog';
import { Task } from './task';

export interface StoryTemplateTask {
  id: number;
  position: number;
  name: string;
  description: string | null;
  estimation: number | null;
  color: string | null;
  /** Repository (linked to the project) the generated task belongs to. */
  repositoryId: number | null;
}

export interface StoryTemplate {
  id: number;
  name: string;
  description: string | null;
  storyType: StoryType | null;
  position: number;
  tasks: StoryTemplateTask[];
  /** Own colour given to the stories created from the template; null for none. */
  color: string | null;
}

export interface StoryTemplateTaskRequest {
  name: string;
  description: string | null;
  estimation: number | null;
  color: string | null;
  repositoryId: number | null;
}

/** The task list is ordered: the server numbers the tasks 1..n in the order sent. */
export interface StoryTemplateRequest {
  name: string;
  description: string | null;
  storyType: StoryType | null;
  tasks: StoryTemplateTaskRequest[];
  /** Omitted keeps the current colour; an empty string clears it. */
  color?: string;
}

export interface ApplyTemplateResult {
  created: Task[];
  /** Names of the template tasks the story already had. */
  skipped: string[];
}

export const MAX_TEMPLATE_TASKS = 50;
