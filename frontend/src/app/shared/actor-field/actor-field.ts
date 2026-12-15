// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiBooleanHandler, TuiStringHandler } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiFilterByInputPipe,
  TuiHint,
  TuiIcon,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiInputChip, TuiMultiSelect } from '@taiga-ui/kit';
import { startWith, switchMap } from 'rxjs';
import { ActorApi } from '../../core/backlog/actor-api';
import { Actor, MAX_ACTORS_PER_STORY } from '../../model/actor';

/**
 * The actors a story is written for, picked from the project's actors, with a helper that starts
 * the description with "As <actor>, I want " and links that actor.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiFilterByInputPipe,
    TuiHint,
    TuiIcon,
    TuiInputChip,
    TuiLabel,
    TuiMultiSelect,
    TuiTextfield,
  ],
  selector: 'kn-actor-field',
  templateUrl: './actor-field.html',
  styleUrl: './actor-field.scss',
})
export class ActorField {
  private readonly api = inject(ActorApi);
  private readonly transloco = inject(TranslocoService);

  readonly control = input.required<FormControl<number[]>>();
  /** The story description the "As ..." helper writes into; no helper without it. */
  readonly description = input<FormControl<string> | null>(null);
  readonly projectId = input.required<number>();
  readonly readOnly = input(false);
  readonly testId = input.required<string>();
  /** The helper wrote into the description: the page puts the caret there to finish the sentence. */
  readonly written = output();

  private readonly ids = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) => control.valueChanges.pipe(startWith(control.value))),
    ),
    { initialValue: [] as number[] },
  );
  /** Set once the user reaches for the actors; a story without any loads nothing on its own. */
  private readonly wanted = signal(false);
  private readonly loaded = rxResource({
    params: () => (this.wanted() || this.ids().length > 0 ? this.projectId() : undefined),
    stream: ({ params }) => this.api.list(params),
  });
  protected readonly actors = computed<Actor[]>(() =>
    this.loaded.hasValue() ? this.loaded.value() : [],
  );
  protected readonly actorIds = computed(() => this.actors().map((actor) => actor.id));
  protected readonly helperOpen = signal(false);
  protected readonly loading = computed(() => this.loaded.isLoading());

  protected readonly label: TuiStringHandler<number> = (id) =>
    this.actors().find((actor) => actor.id === id)?.name ?? `#${id}`;

  /**
   * Typed text that names no actor of the project is never added as a chip, and once the story
   * names as many actors as it may, only the ones already picked stay selectable.
   */
  protected readonly refused: TuiBooleanHandler<unknown> = (item) =>
    typeof item !== 'number' ||
    !this.actorIds().includes(item) ||
    (this.full() && !this.ids().includes(item));
  private readonly full = computed(() => this.ids().length >= MAX_ACTORS_PER_STORY);

  protected want(): void {
    this.wanted.set(true);
  }

  protected toggleHelper(open: boolean): void {
    this.wanted.set(true);
    this.helperOpen.set(open);
  }

  protected linked(actor: Actor): boolean {
    return this.ids().includes(actor.id);
  }

  /** An empty description starts with the sentence; otherwise it goes on a new line at the end. */
  protected writeAs(actor: Actor): void {
    this.helperOpen.set(false);
    const description = this.description();
    if (description) {
      const sentence = this.transloco.translate('actors.asA.sentence', { name: actor.name });
      const text = description.value.trimEnd();
      description.setValue(text ? `${text}\n${sentence}` : sentence);
      description.markAsDirty();
      this.written.emit();
    }
    const control = this.control();
    if (!control.value.includes(actor.id) && !this.full()) {
      control.setValue([...control.value, actor.id]);
      control.markAsDirty();
    }
  }
}

/** Focuses a description textarea with the caret after its text, where the "As ..." sentence ends. */
export function focusAtEnd(area: HTMLTextAreaElement | undefined): void {
  if (!area) {
    return;
  }
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
}
