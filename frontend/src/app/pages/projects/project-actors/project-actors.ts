// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Params, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { startWith, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ActorApi } from '../../../core/backlog/actor-api';
import { BacklogLink, backlogLink } from '../../../core/backlog/backlog-link';
import { ProjectContext } from '../../../core/project/project-context';
import { confirmAction } from '../../../core/confirm';
import { restoreFocus } from '../../../core/focus';
import { validationMessage } from '../../../core/form-error';
import { pluralKey } from '../../../core/i18n/plural';
import { Actor, MAX_ACTOR_NAME } from '../../../model/actor';

/** "New" or the actor being renamed; null when no editor is open. */
type Editing = { kind: 'new' } | { kind: 'edit'; actor: Actor } | null;

/** The actors (personas) of a project: read by every member, written by the PO and the SM. */
@Component({
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiError,
    TuiHeader,
    TuiInput,
    TuiLabel,
    TuiSkeleton,
    TuiLink,
    TuiTitle,
    RouterLink,
  ],
  selector: 'kn-project-actors',
  styleUrl: './project-actors.scss',
  templateUrl: './project-actors.html',
})
export class ProjectActors {
  private readonly api = inject(ActorApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly context = inject(ProjectContext);

  readonly projectId = input.required<number>();
  readonly editable = input(false);

  protected readonly actors = signal<Actor[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly editing = signal<Editing>(null);
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);
  protected readonly maxName = MAX_ACTOR_NAME;
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(MAX_ACTOR_NAME),
      ],
    }),
  });
  private readonly name = this.form.controls.name;
  private readonly nameValue = toSignal(this.name.valueChanges.pipe(startWith('')));
  protected readonly nameError = computed(() => {
    this.nameValue();
    if (this.nameTaken()) {
      return this.transloco.translate('errors.ACTOR_NAME_TAKEN');
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.name.errors, 'validation.required')
      : null;
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.load(projectId));
    });
  }

  protected load(projectId = this.projectId(), focusIds: string[] = []): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(projectId).subscribe({
      next: (actors) => {
        this.actors.set(actors);
        this.loading.set(false);
        if (focusIds.length > 0) {
          restoreFocus(this.injector, this.host, focusIds);
        }
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected actorStories(actor: Actor): BacklogLink | null {
    const key = this.context.key();
    return key === null ? null : backlogLink(key, { filters: { actorId: actor.id } });
  }

  protected storyCount(actor: Actor): string {
    return this.transloco.translate(
      pluralKey(this.transloco, 'details.counts.stories', actor.storyCount),
      { count: actor.storyCount },
    );
  }

  protected isEdited(actor: Actor): boolean {
    const editing = this.editing();
    return editing?.kind === 'edit' && editing.actor.id === actor.id;
  }

  protected open(editing: Exclude<Editing, null>): void {
    this.submitted.set(false);
    this.nameTaken.set(false);
    this.name.reset(editing.kind === 'edit' ? editing.actor.name : '');
    this.editing.set(editing);
    restoreFocus(this.injector, this.host, ['kn-actor-form-name-input']);
  }

  protected cancel(): void {
    const editing = this.editing();
    this.editing.set(null);
    restoreFocus(this.injector, this.host, [
      editing?.kind === 'edit' ? `kn-actor-${editing.actor.id}-edit` : 'kn-actors-new',
    ]);
  }

  protected save(): void {
    this.submitted.set(true);
    const editing = this.editing();
    if (editing === null || this.name.invalid || this.saving()) {
      return;
    }
    const request = { name: this.name.value.trim() };
    const call =
      editing.kind === 'edit'
        ? this.api.update(this.projectId(), editing.actor.id, request)
        : this.api.create(this.projectId(), request);
    this.saving.set(true);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.editing.set(null);
        this.notify('actors.saved', saved.name);
        this.load(this.projectId(), [
          editing.kind === 'edit' ? `kn-actor-${saved.id}-edit` : 'kn-actors-new',
        ]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (code === 'ACTOR_NAME_TAKEN') {
          this.nameTaken.set(true);
          return;
        }
        this.fail(code);
      },
    });
  }

  protected clearNameTaken(): void {
    this.nameTaken.set(false);
  }

  /** The stories stay; the confirmation says how many lose the actor. */
  protected remove(actor: Actor): void {
    const projectId = this.projectId();
    const focusIds = this.focusAfterRemoval(actor);
    confirmAction(
      this.dialogs,
      this.transloco,
      'actors.deleteTitle',
      actor.storyCount === 0 ? 'actors.deleteUnused' : 'actors.deleteConfirm',
      { name: actor.name, stories: this.storyCount(actor) },
      'common.delete',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.delete(projectId, actor.id)))
      .subscribe({
        next: () => {
          if (this.isEdited(actor)) {
            this.editing.set(null);
          }
          this.notify('actors.deleted', actor.name);
          this.load(projectId, focusIds);
        },
        error: (error: unknown) => this.fail(apiError(error).code),
      });
  }

  private notify(key: string, name: string): void {
    this.notifications
      .open(this.transloco.translate(key, { name }), { appearance: 'positive' })
      .subscribe();
  }

  private fail(code: string): void {
    this.notifications
      .open(errorMessage(this.transloco, code), { appearance: 'negative' })
      .subscribe();
  }

  /** After a delete the focus goes to the next actor's edit button, else the previous one's. */
  private focusAfterRemoval(actor: Actor): string[] {
    const list = this.actors();
    const index = list.indexOf(actor);
    return [list[index + 1], list[index - 1]]
      .filter((other) => other !== undefined)
      .map((other) => `kn-actor-${other.id}-edit`)
      .concat('kn-actors-new');
  }
}
