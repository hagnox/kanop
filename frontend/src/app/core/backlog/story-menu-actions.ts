// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { Story } from '../../model/backlog';
import { appAddress } from '../app-url';
import { confirmAction } from '../confirm';
import { storyPagePath } from '../project/project-ref';

/**
 * Emits once when the story may go back to the backlog: at once for a planned story, after the
 * user's confirmation for one in progress (it leaves the sprint with its tasks). Emits nothing on
 * cancel.
 */
export function confirmStoryUnplan(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  story: Pick<Story, 'state'>,
  id: string,
): Observable<boolean> {
  if (story.state !== 'IN_PROGRESS') {
    return of(true);
  }
  return confirmAction(
    dialogs,
    transloco,
    'backlog.detail.unplanTitle',
    'backlog.detail.unplanConfirm',
    { id },
    'backlog.detail.unplan',
  );
}

/** Legacy permalink: the story's page (`/projects/KAN/stories/12`), which opens it in the backlog. */
export function copyStoryPermalink(doc: Document, storyRef: string): Promise<void> {
  const url = appAddress(doc, storyPagePath(storyRef));
  return (
    doc.defaultView?.navigator.clipboard?.writeText(url) ??
    Promise.reject(new Error('clipboard unavailable'))
  );
}
