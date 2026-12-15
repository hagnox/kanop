// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { Story } from '../../model/backlog';
import { Task } from '../../model/task';
import { LinkToast, LinkToastData } from '../../shared/link-toast/link-toast';
import {
  StoryChoice,
  StoryPickDialog,
  StoryPickDialogData,
} from '../../shared/story-pick-dialog/story-pick-dialog';
import { apiError, errorMessage } from '../api-error';
import { confirmAction } from '../confirm';
import { backlogLink } from '../backlog/backlog-link';
import { ProjectContext } from '../project/project-context';
import { referenceOf, unbroken } from '../scm/reference';
import { TaskApi } from './task-api';

const STORY_PICK = new PolymorpheusComponent(StoryPickDialog);

/** What a task action came to: its result, or a failure the user was already told about. */
export type TaskOutcome<T> = { ok: true; value: T } | { ok: false };

/** The actions a task's menu offers, by `TaskActions` flag. */
export type TaskCommand =
  'take' | 'release' | 'toggleBlocked' | 'copy' | 'turnIntoStory' | 'moveToStory' | 'remove';

/** A menu command's outcome; `gone` once the task left the board, so whatever showed it closes. */
export type CommandOutcome = TaskOutcome<unknown> & { gone: boolean };

/** These end the task. */
const TASK_ENDING_COMMANDS: readonly TaskCommand[] = ['turnIntoStory', 'remove'];

/**
 * The task actions of the board card menu and of the task panel: the confirmation where one is
 * asked, the call and the message that says how it went. A cancelled confirmation emits nothing.
 */
@Service()
export class TaskCommands {
  private readonly api = inject(TaskApi);
  private readonly context = inject(ProjectContext);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  /** The one form a task is named by in messages: `KAN-T12`, as in the panel and the forge links. */
  reference(task: Pick<Task, 'uid'>): string {
    return referenceOf(null, this.context.key() ?? '', 'TASK', task.uid);
  }

  run(command: TaskCommand, projectId: number, task: Task): Observable<CommandOutcome> {
    if (command === 'moveToStory') {
      return this.moveToStory(projectId, task).pipe(
        map((outcome) => ({
          ...outcome,
          gone: outcome.ok && outcome.value.sprintId !== task.sprintId,
        })),
      );
    }
    const run: Observable<TaskOutcome<unknown>> = this[command](projectId, task);
    return run.pipe(
      map((outcome) => ({
        ...outcome,
        gone: outcome.ok && TASK_ENDING_COMMANDS.includes(command),
      })),
    );
  }

  take(projectId: number, task: Task): Observable<TaskOutcome<Task>> {
    return this.send(this.api.take(projectId, task.id), () => this.say('board.detail.taken', task));
  }

  release(projectId: number, task: Task): Observable<TaskOutcome<Task>> {
    return this.send(this.api.release(projectId, task.id), () =>
      this.say('board.detail.released', task),
    );
  }

  toggleBlocked(projectId: number, task: Task): Observable<TaskOutcome<Task>> {
    return this.send(this.api.setBlocked(projectId, task.id, !task.blocked), () =>
      this.say(task.blocked ? 'board.detail.unblocked' : 'board.detail.blocked', task),
    );
  }

  setRemaining(projectId: number, task: Task, value: number): Observable<TaskOutcome<Task>> {
    return this.send(this.api.setEstimation(projectId, task.id, value), () =>
      this.say('board.detail.remainingUpdated', task),
    );
  }

  copy(projectId: number, task: Task): Observable<TaskOutcome<Task>> {
    return this.send(this.api.copy(projectId, task.id), (copy) =>
      this.say('board.detail.copied', copy),
    );
  }

  /** Legacy makeStory: the task gives way to a sandbox story that keeps its comments and files. */
  turnIntoStory(projectId: number, task: Task): Observable<TaskOutcome<Story>> {
    return this.confirm(
      task,
      'board.detail.turnIntoStoryTitle',
      'board.detail.turnIntoStoryConfirm',
      'board.detail.turnIntoStory',
    ).pipe(
      switchMap(() =>
        this.send(this.api.turnIntoStory(projectId, task.id), (story) => this.storyCreated(story)),
      ),
    );
  }

  /**
   * Asks for the story, then moves the task under it; closing the picker does nothing. The moved task
   * may have left its sprint (`sprintId` changed): whatever showed it on a board lets it go.
   */
  moveToStory(projectId: number, task: Task): Observable<TaskOutcome<Task>> {
    return this.dialogs
      .open<StoryChoice>(STORY_PICK, {
        label: this.transloco.translate('board.detail.moveToStoryTitle', {
          ref: unbroken(this.reference(task)),
        }),
        size: 'm',
        data: {
          projectId,
          projectKey: this.context.key() ?? '',
          kanban: this.context.isKanban(),
          task,
        } satisfies StoryPickDialogData,
      })
      .pipe(
        switchMap((story) =>
          this.send(this.api.moveToStory(projectId, task.id, story.id), (moved) =>
            this.notifications
              .open(
                this.transloco.translate('board.detail.movedToStory', {
                  ref: this.reference(moved),
                  story: referenceOf(null, this.context.key() ?? '', 'STORY', story.uid),
                }),
                { appearance: 'positive' },
              )
              .subscribe(),
          ),
        ),
      );
  }

  remove(projectId: number, task: Task): Observable<TaskOutcome<void>> {
    return this.confirm(
      task,
      'board.detail.deleteTitle',
      'board.detail.deleteConfirm',
      'common.delete',
      'primary-destructive',
    ).pipe(
      switchMap(() =>
        this.send(this.api.delete(projectId, task.id), () =>
          this.say('board.detail.deleted', task),
        ),
      ),
    );
  }

  private confirm(
    task: Task,
    titleKey: string,
    contentKey: string,
    yesKey: string,
    appearance: 'primary' | 'primary-destructive' = 'primary',
  ): Observable<boolean> {
    return confirmAction(
      this.dialogs,
      this.transloco,
      titleKey,
      contentKey,
      { name: task.name, ref: unbroken(this.reference(task)) },
      yesKey,
      appearance,
    );
  }

  private send<T>(request: Observable<T>, done: (value: T) => void): Observable<TaskOutcome<T>> {
    return request.pipe(
      tap(done),
      map((value): TaskOutcome<T> => ({ ok: true, value })),
      catchError((error: unknown) => {
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
        return of<TaskOutcome<T>>({ ok: false });
      }),
    );
  }

  private say(key: string, task: Task): void {
    this.notifications
      .open(this.transloco.translate(key, { ref: this.reference(task) }), {
        appearance: 'positive',
      })
      .subscribe();
  }

  /** The new story is in the sandbox, out of the board's sight: the message links to it. */
  private storyCreated(story: Story): void {
    const key = this.context.key() ?? '';
    const ref = referenceOf(null, key, 'STORY', story.uid);
    this.notifications
      .open(new PolymorpheusComponent(LinkToast), {
        appearance: 'positive',
        // Long enough to read the message and reach its link (3 s by default).
        autoClose: 10_000,
        data: <LinkToastData>{
          text: this.transloco.translate('board.detail.turnedIntoStory', { id: ref }),
          link: this.transloco.translate('board.detail.openStory', { id: ref }),
          ...backlogLink(key, { story: story.id }),
        },
      })
      .subscribe();
  }
}
