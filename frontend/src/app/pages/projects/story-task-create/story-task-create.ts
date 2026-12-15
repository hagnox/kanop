// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
  TuiNumberFormat,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiInputNumber, TuiTextarea } from '@taiga-ui/kit';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { TaskApi } from '../../../core/board/task-api';
import { TaskCommands } from '../../../core/board/task-commands';
import { validationMessage } from '../../../core/form-error';
import { injectNumberFormat } from '../../../core/i18n/number-format';
import { Task } from '../../../model/task';

/**
 * Legacy story Tasks tab footer (`story.task.new.html`): a name and an estimation, Enter submits.
 * The form stays open and takes the focus back, so several tasks are typed in a row.
 */
@Component({
  host: { '[class.open]': 'open()' },
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiNumberFormat,
    TuiTextarea,
  ],
  selector: 'kn-story-task-create',
  styleUrl: './story-task-create.scss',
  templateUrl: './story-task-create.html',
})
export class StoryTaskCreate {
  private readonly api = inject(TaskApi);
  private readonly commands = inject(TaskCommands);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  readonly created = output<Task>();

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('name');
  protected readonly numberFormat = injectNumberFormat();
  /** Collapsed to one "New task" line until activated, so a short panel keeps its task rows. */
  protected readonly open = signal(false);
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly descriptionOpen = signal(false);
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    estimation: new FormControl<number | null>(null, [Validators.min(0)]),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
  });
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly nameError = computed(() => {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.name.errors)
      : null;
  });

  protected show(): void {
    this.open.set(true);
    afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Escape folds the form (the draft is kept) instead of closing the whole details panel. */
  protected hide(event: Event): void {
    event.stopPropagation();
    this.open.set(false);
    afterNextRender(
      () =>
        this.host.querySelector<HTMLElement>('[data-testid="kn-story-tasks-create-open"]')?.focus(),
      { injector: this.injector },
    );
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) {
      return;
    }
    const { name, estimation, description } = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .createForStory(this.projectId(), this.storyId(), {
        name: name.trim(),
        description: description.trim(),
        notes: '',
        estimation,
        color: null,
      })
      .subscribe({
        next: (task) => {
          this.saving.set(false);
          this.form.reset({ name: '', estimation: null, description: '' });
          this.descriptionOpen.set(false);
          this.submitted.set(false);
          this.notifications
            .open(
              this.transloco.translate('details.tasks.created', {
                ref: this.commands.reference(task),
              }),
              {
                appearance: 'positive',
              },
            )
            .subscribe();
          this.created.emit(task);
          this.nameInput()?.nativeElement.focus();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe();
        },
      });
  }
}
