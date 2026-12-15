// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  type TuiDialogContext,
  TuiDropdown,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { map, startWith } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { apiError, errorMessage } from '../../../core/api-error';
import { guardDiscard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import { PortfolioApi } from '../../../core/portfolio/portfolio-api';
import { ProjectApi } from '../../../core/project/project-api';
import {
  PORTFOLIO_DESCRIPTION_MAX,
  PORTFOLIO_FRAMEWORKS,
  PORTFOLIO_NAME_MAX,
  PORTFOLIO_PROJECT_MAX,
  Portfolio,
  PortfolioFramework,
} from '../../../model/portfolio';
import { PROJECT_KEY_PATTERN } from '../../../model/project';
import { ProjectPicker } from '../../../shared/project-picker/project-picker';

type Field = 'fkey' | 'name' | 'description';

/** Refusals about the chosen projects: the picker shows them instead of a notification. */
const PROJECT_REFUSALS = [
  'PORTFOLIO_PROJECT_TAKEN',
  'PORTFOLIO_PROJECT_NOT_PRODUCT_OWNER',
  'PORTFOLIO_PROJECT_LIMIT',
  'PROJECT_NOT_FOUND',
];

/** Creates a portfolio, or edits the one given as data; answers the saved portfolio. */
@Component({
  imports: [
    ProjectPicker,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiSelect,
    TuiTextarea,
  ],
  selector: 'kn-portfolio-form-dialog',
  styleUrl: './portfolio-form-dialog.scss',
  templateUrl: './portfolio-form-dialog.html',
})
export class PortfolioFormDialog {
  private readonly api = inject(PortfolioApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Portfolio, Portfolio | null>>();
  private readonly admin = inject(Auth).me()?.admin ?? false;

  protected readonly edited = this.context.data;
  protected readonly frameworks = PORTFOLIO_FRAMEWORKS;
  protected readonly projectMax = PORTFOLIO_PROJECT_MAX;
  protected readonly form = new FormGroup({
    fkey: new FormControl(this.edited?.fkey ?? '', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(10),
        Validators.pattern(PROJECT_KEY_PATTERN),
      ],
    }),
    name: new FormControl(this.edited?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(PORTFOLIO_NAME_MAX)],
    }),
    description: new FormControl(this.edited?.description ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(PORTFOLIO_DESCRIPTION_MAX)],
    }),
    framework: new FormControl<PortfolioFramework>(this.edited?.framework ?? 'DEFAULT', {
      nonNullable: true,
    }),
    projectIds: new FormControl<number[]>(this.edited?.projects.map((p) => p.id) ?? [], {
      nonNullable: true,
    }),
  });
  /** A project joins a portfolio through its product owner (the server checks it again). */
  protected readonly projects = toSignal(
    inject(ProjectApi)
      .list('mine')
      .pipe(
        map((projects) =>
          projects
            .filter(
              (project) =>
                !project.archived && (this.admin || project.myRoles.includes('PRODUCT_OWNER')),
            )
            .sort((a, b) => a.name.localeCompare(b.name)),
        ),
      ),
    { initialValue: [] },
  );
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly keyTaken = signal(false);
  /** A refusal about the chosen projects, shown under the picker until they change. */
  protected readonly projectsRefused = signal<string | null>(null);
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly keyError = computed(() =>
    this.keyTaken() ? this.transloco.translate('errors.PORTFOLIO_KEY_TAKEN') : this.error('fkey'),
  );
  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly projectsError = computed(() => {
    this.values();
    return this.form.controls.projectIds.value.length > PORTFOLIO_PROJECT_MAX
      ? this.transloco.translate('errors.PORTFOLIO_PROJECT_LIMIT')
      : this.projectsRefused();
  });
  protected readonly frameworkLabel = (framework: PortfolioFramework): string =>
    this.transloco.translate(`portfolios.frameworks.${framework}`);
  /** A project of the portfolio the user cannot add (not its product owner) keeps its name. */
  protected readonly unknownProject = (id: number): string => {
    const project = this.edited?.projects.find((candidate) => candidate.id === id);
    return project ? `${project.pkey} · ${project.name}` : `#${id}`;
  };

  /** A project in another portfolio cannot be added: the server would refuse it (409). */
  protected readonly takenProject = (id: number): string | null => {
    const project = this.projects().find((candidate) => candidate.id === id);
    const own = this.edited?.projects.some((candidate) => candidate.id === id) ?? false;
    return project?.inPortfolio && !own
      ? this.transloco.translate('portfolios.form.projectTaken')
      : null;
  };

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
    this.form.controls.projectIds.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.projectsRefused.set(null));
  }

  protected uppercaseKey(): void {
    const control = this.form.controls.fkey;
    this.keyTaken.set(false);
    const upper = control.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (upper !== control.value) {
      control.setValue(upper);
    }
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    if (
      this.form.invalid ||
      this.form.controls.projectIds.value.length > PORTFOLIO_PROJECT_MAX ||
      this.loading()
    ) {
      return;
    }
    const value = this.form.getRawValue();
    const request = {
      ...value,
      name: value.name.trim(),
      description: value.description.trim() || null,
    };
    this.loading.set(true);
    (this.edited ? this.api.update(this.edited.id, request) : this.api.create(request)).subscribe({
      next: (portfolio) => this.context.completeWith(portfolio),
      error: (error: unknown) => {
        this.loading.set(false);
        const { code } = apiError(error);
        if (code === 'PORTFOLIO_KEY_TAKEN') {
          this.keyTaken.set(true);
          return;
        }
        if (PROJECT_REFUSALS.includes(code)) {
          this.projectsRefused.set(errorMessage(this.transloco, code));
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate(
              this.edited ? 'portfolios.edit.failed' : 'portfolios.create.failed',
            ),
          })
          .subscribe();
      },
    });
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors, 'validation.projectKey')
      : null;
  }
}
