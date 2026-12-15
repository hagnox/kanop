// SPDX-License-Identifier: AGPL-3.0-only
import { BoardColumn, BoardType } from '../../model/board-column';
import { Feature, Story } from '../../model/backlog';
import { Release, Sprint } from '../../model/planning';
import { NotesTemplate } from '../../model/notes';
import { StoryTemplate } from '../../model/story-template';
import { Tag } from '../../model/tag';
import { Task } from '../../model/task';

export function story(overrides: Partial<Story> = {}): Story {
  return {
    id: 10,
    uid: 1,
    ref: 'KAN-1',
    name: 'Login page',
    description: null,
    notes: null,
    type: 'USER_STORY',
    state: 'SUGGESTED',
    rank: 1,
    effort: null,
    businessValue: 0,
    origin: null,
    affectVersion: null,
    creator: { id: 77, username: 'c', firstName: 'C', lastName: 'C' },
    featureId: null,
    sprintId: null,
    dependsOnId: null,
    testState: 'NO_TEST',
    acceptanceTestCount: 0,
    acceptanceTestFailedCount: 0,
    acceptanceTestToCheckCount: 0,
    taskCount: 0,
    doneTaskCount: 0,
    commentCount: 0,
    docCount: 0,
    attachmentCount: 0,
    remainingTime: null,
    suggestedAt: null,
    acceptedAt: null,
    estimatedAt: null,
    plannedAt: null,
    inProgressAt: null,
    doneAt: null,
    tags: [],
    kanbanColumnId: null,
    templateId: null,
    color: null,
    actorIds: [],
    ...overrides,
  };
}

export function feature(overrides: Partial<Feature> = {}): Feature {
  return {
    id: 3,
    uid: 1,
    name: 'Authentication',
    description: null,
    notes: null,
    color: '#3b82f6',
    businessValue: null,
    type: 'FUNCTIONAL',
    rank: 1,
    releaseId: null,
    state: 'TODO',
    storyCount: 4,
    doneStoryCount: 1,
    attachmentCount: 0,
    totalEffort: 13,
    createdAt: '2026-01-05T08:00:00Z',
    doneAt: null,
    tags: [],
    ...overrides,
  };
}

export function release(overrides: Partial<Release> = {}): Release {
  return {
    id: 1,
    name: 'R1',
    vision: null,
    startDate: '2026-01-01',
    endDate: '2026-03-31',
    state: 'WAIT',
    orderNumber: 1,
    ref: 'R1',
    inProgressAt: null,
    doneAt: null,
    sprintCount: 0,
    openSprintCount: 0,
    attachmentCount: 0,
    featureIds: [],
    plannedEffort: 0,
    doneEffort: 0,
    ...overrides,
  };
}

export function sprint(overrides: Partial<Sprint> = {}): Sprint {
  return {
    id: 21,
    releaseId: 1,
    orderNumber: 1,
    index: 1,
    number: 1,
    ref: 'S1',
    goal: 'Login',
    startDate: '2026-01-01',
    endDate: '2026-01-14',
    state: 'WAIT',
    velocity: null,
    capacity: 0,
    plannedEffort: 0,
    initialRemainingTime: null,
    remainingTime: null,
    deliveredVersion: null,
    retrospective: null,
    doneDefinition: null,
    storyCount: 0,
    doneStoryCount: 0,
    attachmentCount: 0,
    inProgressAt: null,
    doneAt: null,
    ...overrides,
  };
}

export function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 100,
    uid: 1,
    sprintId: 21,
    storyId: 10,
    type: 'STORY',
    state: 'TODO',
    rank: 1,
    name: 'Write tests',
    description: null,
    notes: null,
    estimation: 4,
    initialEstimation: null,
    spent: null,
    blocked: false,
    color: '#facc15',
    responsible: null,
    creator: { id: 77, username: 'c', firstName: 'C', lastName: 'C' },
    inProgressAt: null,
    doneAt: null,
    tags: [],
    columnId: null,
    attachmentCount: 0,
    ...overrides,
  };
}

/** The default columns of a board, as the backend creates them. */
export function boardColumns(board: BoardType = 'SCRUM'): BoardColumn[] {
  return (['TODO', 'IN_PROGRESS', 'DONE'] as const).map((category, index) => ({
    id: (board === 'SCRUM' ? 900 : 950) + index,
    board,
    name: { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' }[category],
    category,
    position: index + 1,
    wipLimit: null,
  }));
}

export function storyTemplate(overrides: Partial<StoryTemplate> = {}): StoryTemplate {
  return {
    id: 8,
    name: 'Feature',
    description: null,
    storyType: null,
    position: 1,
    color: null,
    tasks: [
      {
        id: 81,
        position: 1,
        name: 'Code',
        description: null,
        estimation: 3,
        color: null,
        repositoryId: null,
      },
      {
        id: 82,
        position: 2,
        name: 'Review',
        description: null,
        estimation: null,
        color: null,
        repositoryId: null,
      },
    ],
    ...overrides,
  };
}

export function tag(overrides: Partial<Tag> = {}): Tag {
  return {
    id: 3,
    name: 'Java',
    color: '#297afc',
    description: null,
    scope: 'PROJECT',
    projectId: 5,
    archived: false,
    ...overrides,
  };
}

export function notesTemplate(overrides: Partial<NotesTemplate> = {}): NotesTemplate {
  return {
    id: 4,
    name: 'Release notes',
    format: 'MARKDOWN',
    header: '# {release.name}',
    footer: null,
    position: 1,
    sections: [
      {
        header: '## Fixes',
        footer: null,
        storyType: 'DEFECT',
        tags: ['ui'],
        lineTemplate: '- {story.ref} {story.name}',
      },
    ],
    ...overrides,
  };
}
