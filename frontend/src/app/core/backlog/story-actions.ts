// SPDX-License-Identifier: AGPL-3.0-only
import { Story } from '../../model/backlog';

export interface StoryPermissions {
  canWrite: boolean;
  productOwner: boolean;
  team: boolean;
  creator: boolean;
  /** Scrum project: stories move through sprints, a Kanban project has no sprint. */
  scrum: boolean;
}

export interface StoryActions {
  edit: boolean;
  accept: boolean;
  returnToSandbox: boolean;
  estimate: boolean;
  delete: boolean;
  turnInto: boolean;
  split: boolean;
  copy: boolean;
  /** Sprint moves of a planned story (back to the backlog, to the next sprint). */
  sprintMoves: boolean;
  moveToTop: boolean;
}

/** Entries of the story details menu. */
export type StoryMenuAction =
  | 'accept'
  | 'turnIntoFeature'
  | 'turnIntoTask'
  | 'done'
  | 'undone'
  | 'shiftToNext'
  | 'plan'
  | 'estimate'
  | 'moveToTop'
  | 'split'
  | 'copy'
  | 'copyPermalink'
  | 'unplan'
  | 'returnToSandbox'
  | 'generateTasks'
  | 'createBranches'
  | 'planningPoker'
  | 'delete';

/**
 * Legacy menu order (`story.controllers.js` menus); Kanop's own entries come before Delete, which
 * stays last like in legacy.
 */
const MENU_ORDER: readonly StoryMenuAction[] = [
  'accept',
  'turnIntoFeature',
  'turnIntoTask',
  'done',
  'undone',
  'shiftToNext',
  'plan',
  'estimate',
  'moveToTop',
  'split',
  'copy',
  'copyPermalink',
  'unplan',
  'returnToSandbox',
  'generateTasks',
  'createBranches',
  'planningPoker',
  'delete',
];

export interface StoryMenuItem {
  labelKey: string;
  icon: string;
}

/** One label and icon per entry, wherever a story menu is shown (legacy uses one story menu). */
export const STORY_MENU_ITEMS: Readonly<Record<StoryMenuAction, StoryMenuItem>> = {
  accept: { labelKey: 'backlog.detail.accept', icon: '@tui.thumbs-up' },
  turnIntoFeature: { labelKey: 'backlog.detail.turnIntoFeature', icon: '@tui.puzzle' },
  turnIntoTask: { labelKey: 'backlog.detail.turnIntoTask', icon: '@tui.siren' },
  split: { labelKey: 'backlog.detail.split', icon: '@tui.split' },
  copy: { labelKey: 'backlog.detail.copy', icon: '@tui.copy' },
  returnToSandbox: { labelKey: 'backlog.detail.returnToSandbox', icon: '@tui.undo-2' },
  shiftToNext: { labelKey: 'backlog.detail.shiftToNext', icon: '@tui.arrow-right-to-line' },
  done: { labelKey: 'backlog.detail.markDone', icon: '@tui.check' },
  undone: { labelKey: 'backlog.detail.markInProgress', icon: '@tui.rotate-ccw' },
  moveToTop: { labelKey: 'backlog.detail.moveToTop', icon: '@tui.arrow-up-to-line' },
  copyPermalink: { labelKey: 'backlog.detail.copyPermalink', icon: '@tui.link' },
  plan: { labelKey: 'backlog.detail.plan', icon: '@tui.calendar-plus' },
  estimate: { labelKey: 'backlog.detail.estimate', icon: '@tui.calculator' },
  unplan: { labelKey: 'backlog.detail.unplan', icon: '@tui.undo-2' },
  delete: { labelKey: 'common.delete', icon: '@tui.trash' },
  generateTasks: { labelKey: 'details.tasks.generateMenu', icon: '@tui.list-plus' },
  createBranches: { labelKey: 'devLinks.branches.create', icon: '@tui.git-branch-plus' },
  planningPoker: { labelKey: 'backlog.detail.planningPoker', icon: '@tui.vote' },
};

export interface StoryMenu {
  primary: StoryMenuAction | null;
  menu: StoryMenuAction[];
}

/**
 * Legacy `shortcutMenu`: the first available entry is the shortcut button (Estimate for an
 * accepted story, Plan for an estimated one, Mark as Done in progress), the others follow in the
 * menu in legacy order.
 */
export function storyMenu(available: ReadonlySet<StoryMenuAction>): StoryMenu {
  const [primary = null, ...menu] = MENU_ORDER.filter((action) => available.has(action));
  return { primary, menu };
}

export function storyActions(story: Story, permissions: StoryPermissions): StoryActions {
  const { canWrite, productOwner, team, creator, scrum } = permissions;
  const inBacklog = story.state === 'ACCEPTED' || story.state === 'ESTIMATED';
  return {
    edit:
      canWrite &&
      ((productOwner && story.state !== 'DONE') || (creator && story.state === 'SUGGESTED')),
    accept: canWrite && productOwner && story.state === 'SUGGESTED',
    returnToSandbox: canWrite && productOwner && inBacklog,
    estimate: canWrite && (team || productOwner) && inBacklog,
    delete: canWrite && (productOwner || creator) && (story.state === 'SUGGESTED' || inBacklog),
    turnInto: canWrite && productOwner && story.state === 'SUGGESTED',
    split: canWrite && productOwner && (story.state === 'SUGGESTED' || inBacklog),
    copy: canWrite && team,
    sprintMoves: canWrite && scrum,
    moveToTop: canWrite && productOwner && inBacklog,
  };
}
