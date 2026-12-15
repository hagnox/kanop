// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus, type TuiStringHandler } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  type TuiDialogContext,
  TuiDropdown,
  TuiHint,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiComboBox } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { catchError, map, of } from 'rxjs';
import { StoryApi } from '../../core/backlog/story-api';
import { SprintApi } from '../../core/planning/sprint-api';
import { referenceOf } from '../../core/scm/reference';
import { Story, onKanbanBoard } from '../../model/backlog';
import { Sprint } from '../../model/planning';
import { Task } from '../../model/task';
import { ClampHint } from '../clamp-hint/clamp-hint';

export interface StoryPickDialogData {
  projectId: number;
  projectKey: string;
  /** A Kanban project has no sprints: the stories are on its board or in the sandbox. */
  kanban: boolean;
  /** The task moved: named in the dialog, its story not offered. */
  task: Pick<Task, 'uid' | 'name' | 'storyId' | 'sprintId'>;
}

export type StoryChoice = Pick<Story, 'id' | 'uid' | 'name' | 'sprintId' | 'state'>;

interface StoryGroup {
  key: string;
  label: string;
  /** Parameters of the label: the sprint's number. */
  params?: Record<string, number>;
  stories: StoryChoice[];
}

/**
 * Picks an open story of the project, searched by reference or name, grouped by where it is planned
 * (the task's sprint first, then each other sprint by number, then the unplanned stories; in a Kanban
 * project the board, then the sandbox): a story elsewhere takes the task off the board. Closes with
 * the story.
 */
@Component({
  imports: [
    ClampHint,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiChevron,
    TuiComboBox,
    TuiDataList,
    TuiDropdown,
    TuiForm,
    TuiHint,
    TuiLabel,
    TuiTextfield,
  ],
  selector: 'kn-story-pick-dialog',
  styleUrl: './story-pick-dialog.scss',
  templateUrl: './story-pick-dialog.html',
})
export class StoryPickDialog {
  private readonly context = injectContext<TuiDialogContext<StoryChoice, StoryPickDialogData>>();
  protected readonly data = this.context.data;

  private readonly failed = signal(false);
  /** Every story of the project, null while loading. */
  private readonly all = toSignal(
    inject(StoryApi)
      .list(this.data.projectId)
      .pipe(
        catchError(() => {
          this.failed.set(true);
          return of<Story[]>([]);
        }),
      ),
    { initialValue: null },
  );
  /** The project's sprints, to name the group of each; none when they could not be read. */
  private readonly sprints = toSignal(
    this.data.kanban
      ? of<Sprint[]>([])
      : inject(SprintApi)
          .list(this.data.projectId)
          .pipe(catchError(() => of<Sprint[]>([]))),
    { initialValue: null },
  );
  protected readonly current = computed(() =>
    this.all()?.find((story) => story.id === this.data.task.storyId),
  );
  private readonly open = computed(() =>
    (this.all() ?? []).filter(
      (story) => story.state !== 'DONE' && story.id !== this.data.task.storyId,
    ),
  );
  protected readonly query = signal('');
  protected readonly control = new FormControl<StoryChoice | null>(null);
  private readonly picked = toSignal(this.control.valueChanges, { initialValue: null });
  protected readonly ready = computed(() => this.picked() !== null);

  protected readonly groups = computed<StoryGroup[]>(() => {
    const sprints = this.sprints();
    if (this.all() === null || sprints === null) {
      return [];
    }
    const picked = this.picked();
    const query = picked !== null && this.query() === this.stringify(picked) ? '' : this.query();
    const matches = this.open().filter((story) =>
      this.stringify(story).toLowerCase().includes(query.trim().toLowerCase()),
    );
    if (this.data.kanban) {
      return [
        { key: 'board', label: 'storyPick.board', stories: matches.filter(onKanbanBoard) },
        {
          key: 'sandbox',
          label: 'storyPick.sandbox',
          stories: matches.filter((story) => !onKanbanBoard(story)),
        },
      ].filter((group) => group.stories.length > 0);
    }
    const sprintId = this.data.task.sprintId;
    const here = (story: StoryChoice) => sprintId !== null && story.sprintId === sprintId;
    const elsewhere = matches.filter((story) => story.sprintId !== null && !here(story));
    const numbers = new Map(sprints.map((sprint) => [sprint.id, sprint.number]));
    // A sprint left unnamed (its list could not be read) joins the others under one heading.
    const number = (story: StoryChoice) => numbers.get(story.sprintId!) ?? null;
    const others = [...new Set(elsewhere.map(number))]
      .sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
      .map((sprint): StoryGroup => ({
        key: `sprint-${sprint}`,
        label: sprint === null ? 'storyPick.otherSprints' : 'storyPick.sprint',
        params: sprint === null ? undefined : { number: sprint },
        stories: elsewhere.filter((story) => number(story) === sprint),
      }));
    return [
      { key: 'here', label: 'storyPick.thisSprint', stories: matches.filter(here) },
      ...others,
      {
        key: 'backlog',
        label: 'storyPick.backlog',
        stories: matches.filter((story) => story.sprintId === null),
      },
    ].filter((group) => group.stories.length > 0);
  });
  /** What the list says when it has no story to offer. */
  protected readonly empty = computed(() => {
    if (this.all() === null || this.sprints() === null) {
      return 'common.loading';
    }
    if (this.failed()) {
      return 'storyPick.loadFailed';
    }
    return this.open().length === 0 ? 'storyPick.none' : 'storyPick.noMatch';
  });

  protected readonly stringify: TuiStringHandler<StoryChoice> = (story) =>
    `${referenceOf(null, this.data.projectKey, 'STORY', story.uid)} ${story.name}`;

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const story = this.control.value;
    if (story !== null) {
      this.context.completeWith(story);
    }
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }
}
