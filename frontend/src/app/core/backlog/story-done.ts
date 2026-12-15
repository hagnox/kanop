// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { Story } from '../../model/backlog';
import { confirmAction } from '../confirm';
import { pluralKey } from '../i18n/plural';

type DoneCounts = Pick<Story, 'acceptanceTestCount' | 'testState' | 'taskCount' | 'doneTaskCount'>;

/** What marking a story done will also change (legacy "Mark as Done" confirm). */
export interface StoryDoneImpact {
  testsPending: boolean;
  openTasks: number;
}

export function storyDoneImpact(story: DoneCounts): StoryDoneImpact {
  return {
    testsPending: story.acceptanceTestCount > 0 && story.testState !== 'SUCCESS',
    openTasks: Math.max(story.taskCount - story.doneTaskCount, 0),
  };
}

/** "None of its 3 tasks is done" when all are open, "2 of its 3 tasks are not done" otherwise. */
function openTasksReason(transloco: TranslocoService, open: number, total: number): string {
  const all = open >= total;
  const key = pluralKey(
    transloco,
    all ? 'backlog.detail.markDoneTasksAll' : 'backlog.detail.markDoneTasksSome',
    all ? total : open,
  );
  return transloco.translate(key, { open: String(open), total: String(total) });
}

/**
 * Emits once when the story may be marked done: at once when nothing else changes, after the
 * user's confirmation when open tasks will be closed or acceptance tests set to passed (the backend
 * does both). Emits nothing when the user cancels.
 */
export function confirmStoryDone(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  story: DoneCounts,
  id: string,
): Observable<boolean> {
  const impact = storyDoneImpact(story);
  const reasons = [
    impact.testsPending ? transloco.translate('backlog.detail.markDoneTests') : null,
    impact.openTasks > 0 ? openTasksReason(transloco, impact.openTasks, story.taskCount) : null,
  ].filter((reason) => reason !== null);
  if (reasons.length === 0) {
    return of(true);
  }
  return confirmAction(
    dialogs,
    transloco,
    'backlog.detail.markDoneTitle',
    'backlog.detail.markDoneConfirm',
    { id, reasons: reasons.join(' ') },
    'backlog.detail.markDone',
  );
}
