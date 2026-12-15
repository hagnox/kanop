// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
  TuiSwitch,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { restoreFocus } from '../../../core/focus';
import { validationMessage } from '../../../core/form-error';
import { safeUrl } from '../../../core/scm/dev-links';
import { ScmApi } from '../../../core/scm/scm-api';
import { ScmFormErrors } from '../../../core/scm/scm-form-errors';
import { formatDate } from '../../../core/planning/format';
import {
  FORGE_ICON,
  ISSUE_SYNC_FORGES,
  SCM_LIMITS,
  ScmConnection,
  ScmRepository,
} from '../../../model/scm';

/**
 * Repositories linked to the project. Every member sees the list; Product Owners and Scrum
 * Masters link (a connection and the full path, checked against the forge) and unlink. While the
 * issue-sync app is active they also turn the issue sync of a repository on or off.
 */
@Component({
  imports: [
    FormsModule,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiHint,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiSelect,
    TuiSkeleton,
    TuiSwitch,
  ],
  selector: 'kn-scm-repositories',
  styleUrl: './scm-repositories.scss',
  templateUrl: './scm-repositories.html',
})
export class ScmRepositories {
  private readonly api = inject(ScmApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly projectId = input.required<number>();
  /** Connections of the project (only known to those who manage them). */
  readonly connections = input<ScmConnection[]>([]);
  readonly editable = input(false);
  /** The issue-sync app is active in the project. */
  readonly issueSyncApp = input(false);
  readonly sectionError = output<string>();

  protected readonly icon = FORGE_ICON;
  protected readonly limits = SCM_LIMITS;
  protected readonly repositories = signal<ScmRepository[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly linking = signal(false);
  protected readonly submitted = signal(false);
  protected readonly syncing = signal<number | null>(null);
  protected readonly serverErrors = new ScmFormErrors(this.transloco);
  protected readonly form = new FormGroup({
    connectionId: new FormControl<number | null>(null, Validators.required),
    fullPath: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(SCM_LIMITS.path)],
    }),
  });

  protected readonly connectionIds = computed(() => this.connections().map(({ id }) => id));
  protected readonly connectionLabel = computed(() => {
    const names = new Map(this.connections().map(({ id, name }) => [id, name]));
    return (id: number): string => names.get(id) ?? '';
  });
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly pathError = computed(() => {
    this.values();
    const server = this.serverErrors.message('path');
    if (server) {
      return server;
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.fullPath.errors)
      : null;
  });
  protected readonly connectionError = computed(() => {
    this.values();
    return this.submitted() && this.form.controls.connectionId.invalid
      ? this.transloco.translate('validation.required')
      : null;
  });

  constructor() {
    this.form.controls.fullPath.valueChanges.subscribe(() => this.serverErrors.clear('path'));
    effect(() => {
      const projectId = this.projectId();
      this.connections();
      untracked(() => this.load(projectId));
    });
    effect(() => {
      const ids = this.connectionIds();
      const selected = this.form.controls.connectionId.value;
      if (selected === null || !ids.includes(selected)) {
        this.form.controls.connectionId.setValue(ids.length === 1 ? ids[0] : null);
      }
    });
  }

  protected load(projectId = this.projectId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.repositories(projectId).subscribe({
      next: (repositories) => {
        this.repositories.set(repositories);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected link(): void {
    this.submitted.set(true);
    if (this.linking() || this.form.invalid) {
      return;
    }
    const { connectionId, fullPath } = this.form.getRawValue();
    this.linking.set(true);
    this.api
      .linkRepository(this.projectId(), { connectionId: connectionId!, fullPath: fullPath.trim() })
      .subscribe({
        next: () => {
          this.linking.set(false);
          this.form.controls.fullPath.reset('');
          this.submitted.set(false);
          this.notifications
            .open(this.transloco.translate('scm.repositories.linked'), { appearance: 'positive' })
            .subscribe();
          this.load();
          restoreFocus(this.injector, this.host, ['kn-scm-link-path-input']);
        },
        error: (error: unknown) => {
          this.linking.set(false);
          this.report(error);
        },
      });
  }

  protected unlink(repository: ScmRepository): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'scm.repositories.unlinkTitle',
      'scm.repositories.unlinkConfirm',
      { path: repository.fullPath },
      'scm.repositories.unlink',
      'primary-destructive',
    ).subscribe(() =>
      this.api.unlinkRepository(this.projectId(), repository.id).subscribe({
        next: () => {
          this.notifications
            .open(this.transloco.translate('scm.repositories.unlinked'), {
              appearance: 'positive',
            })
            .subscribe();
          this.load();
          restoreFocus(this.injector, this.host, ['kn-scm-link-path-input']);
        },
        error: (error: unknown) => this.report(error),
      }),
    );
  }

  protected syncsIssues(repository: ScmRepository): boolean {
    return this.issueSyncApp() && ISSUE_SYNC_FORGES.includes(repository.type);
  }

  protected syncedSince(repository: ScmRepository): string {
    const { by, since } = repository.issueSync!;
    return this.transloco.translate('scm.repositories.issueSyncBy', {
      name: `${by.firstName} ${by.lastName}`,
      date: formatDate(since.slice(0, 10), this.transloco.getActiveLang()),
    });
  }

  protected setIssueSync(repository: ScmRepository, on: boolean): void {
    if (this.syncing() !== null) {
      return;
    }
    this.syncing.set(repository.id);
    const request = on
      ? this.api.startIssueSync(this.projectId(), repository.id)
      : this.api.stopIssueSync(this.projectId(), repository.id);
    request.subscribe({
      next: (saved) => {
        this.syncing.set(null);
        this.repositories.update((list) =>
          list.map((item) => (item.id === saved.id ? saved : item)),
        );
        this.notifications
          .open(
            this.transloco.translate(
              on ? 'scm.repositories.issueSyncOn' : 'scm.repositories.issueSyncOff',
              { path: saved.fullPath },
            ),
            { appearance: 'positive' },
          )
          .subscribe();
      },
      error: (error: unknown) => {
        this.syncing.set(null);
        // The switch already shows the refused value: reloading rebuilds the rows from the server.
        this.load();
        this.report(error);
      },
    });
  }

  protected url(repository: ScmRepository): string | null {
    return safeUrl(repository.webUrl);
  }

  private report(error: unknown): void {
    const { code, target } = this.serverErrors.record(error);
    if (target === 'section') {
      this.sectionError.emit(code);
    } else if (target === null) {
      this.notifications
        .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
        .subscribe();
    }
  }
}
