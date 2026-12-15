// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiHint,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { AcceptanceTestApi } from '../../../core/backlog/acceptance-test-api';
import { moveItem, neighbourIndex, rankOfIndex } from '../../../core/backlog/rank';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { onProjectEvents } from '../../../core/events/live-events';
import { applyChange, byRank } from '../../../core/events/live-order';
import { RESET_EVENT } from '../../../core/events/wire';
import { validationMessage } from '../../../core/form-error';
import {
  ACCEPTANCE_TEST_STATES,
  AcceptanceTest,
  AcceptanceTestState,
  StoryState,
  testStateAppearance,
  testStateIcon,
} from '../../../model/backlog';
import { KanopEvent } from '../../../model/event';

@Component({
  imports: [
    FormsModule,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiHint,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiSelect,
    TuiSkeleton,
    TuiTextarea,
  ],
  selector: 'kn-acceptance-tests',
  styleUrl: './acceptance-tests.scss',
  templateUrl: './acceptance-tests.html',
})
export class AcceptanceTests {
  private readonly api = inject(AcceptanceTestApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  readonly storyState = input.required<StoryState>();
  readonly canManage = input(false);
  readonly changed = output<void>();

  protected readonly tests = signal<AcceptanceTest[]>([]);
  protected readonly loading = signal(false);
  protected readonly placeholders = [1, 2];
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly editing = signal<AcceptanceTest | 'new' | null>(null);
  protected readonly submitted = signal(false);
  protected readonly announcement = signal('');

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(255)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(1000)],
    }),
  });
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly canEditList = computed(() => this.canManage() && this.storyState() !== 'DONE');
  protected readonly stateOptions = computed<AcceptanceTestState[]>(() =>
    this.storyState() === 'IN_PROGRESS' ? ACCEPTANCE_TEST_STATES : ['TO_CHECK'],
  );
  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));

  protected readonly appearance = testStateAppearance;
  protected readonly icon = testStateIcon;
  protected readonly stateLabel = (state: AcceptanceTestState): string =>
    this.transloco.translate(`backlog.testState.${state}`);

  constructor() {
    effect(() => {
      const storyId = this.storyId();
      untracked(() => this.load(storyId));
    });
    onProjectEvents(this.projectId, 'acceptanceTest', (event) => this.receive(event));
  }

  /** Tests of this story changed elsewhere; a test being edited that someone deletes ends the edit. */
  private receive(event: KanopEvent): void {
    if (event.type === RESET_EVENT) {
      this.load();
      return;
    }
    const storyId = this.storyId();
    const before = this.tests();
    const next = applyChange(before, event, {
      belongs: (test) => test.storyId === storyId,
      order: byRank,
    });
    const editing = this.editing();
    if (editing !== null && editing !== 'new' && !next.some((test) => test.id === editing.id)) {
      this.editing.set(null);
      this.notifications
        .open(this.transloco.translate('live.deleted', { item: editing.name }), {
          appearance: 'warning',
        })
        .subscribe();
    }
    this.tests.set(next);
  }

  protected load(storyId = this.storyId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(this.projectId(), storyId).subscribe({
      next: (tests) => {
        this.tests.set(tests);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected neighbour(index: number, direction: -1 | 1): number | null {
    return neighbourIndex(index, direction, this.tests().length);
  }

  protected startCreate(): void {
    this.form.reset({ name: '', description: '' });
    this.submitted.set(false);
    this.editing.set('new');
  }

  protected startEdit(test: AcceptanceTest): void {
    this.form.reset({ name: test.name, description: test.description ?? '' });
    this.submitted.set(false);
    this.editing.set(test);
  }

  protected cancelEdit(): void {
    this.editing.set(null);
  }

  protected save(): void {
    this.submitted.set(true);
    const target = this.editing();
    if (this.form.invalid || target === null || this.busy()) {
      return;
    }
    const request = this.form.getRawValue();
    this.busy.set(true);
    const call =
      target === 'new'
        ? this.api.create(this.projectId(), this.storyId(), request)
        : this.api.update(this.projectId(), this.storyId(), target.id, request);
    call.subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.editing.set(null);
        this.tests.update((all) =>
          target === 'new' ? [...all, saved] : all.map((t) => (t.id === saved.id ? saved : t)),
        );
        this.changed.emit();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected remove(test: AcceptanceTest): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'backlog.tests.confirmTitle',
      'backlog.tests.deleteConfirm',
      { name: test.name },
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.api.delete(this.projectId(), this.storyId(), test.id).subscribe({
        next: () => {
          this.tests.update((all) => all.filter((t) => t.id !== test.id));
          this.changed.emit();
        },
        error: (error: unknown) => this.fail(error),
      }),
    );
  }

  protected setState(test: AcceptanceTest, state: AcceptanceTestState | null): void {
    if (!state || state === test.state) {
      return;
    }
    this.api.setState(this.projectId(), this.storyId(), test.id, state).subscribe({
      next: (saved) => {
        this.tests.update((all) => all.map((t) => (t.id === saved.id ? saved : t)));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.tests.update((all) => [...all]);
        this.fail(error);
      },
    });
  }

  protected move(index: number, to: number): void {
    const test = this.tests()[index];
    if (!test) {
      return;
    }
    const before = this.tests();
    this.tests.set(moveItem(before, index, to));
    this.announcement.set(
      this.transloco.translate('backlog.tests.moved', {
        name: test.name,
        position: to + 1,
        total: before.length,
      }),
    );
    this.api.rank(this.projectId(), this.storyId(), test.id, rankOfIndex(to)).subscribe({
      next: (tests) => this.tests.set(tests),
      error: (error: unknown) => {
        this.fail(error);
        this.load();
      },
    });
  }

  private error(name: 'name' | 'description'): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors)
      : null;
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}
