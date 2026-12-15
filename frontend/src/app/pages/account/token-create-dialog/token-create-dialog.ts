// SPDX-License-Identifier: AGPL-3.0-only
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiCheckbox,
  type TuiDialogContext,
  TuiDropdown,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
  TuiRadio,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { guardDiscard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import { ProjectApi } from '../../../core/project/project-api';
import { TokenApi } from '../../../core/tokens/token-api';
import {
  CreatedAccessToken,
  DEFAULT_TOKEN_EXPIRY_DAYS,
  TOKEN_EXPIRY_DAYS,
  TOKEN_LEVELS,
  TOKEN_NAME_MAX,
  TOKEN_PROJECTS_MAX,
  TokenLevel,
  TokenScope,
} from '../../../model/token';
import { ProjectSummary } from '../../../model/project';
import { ProjectPicker } from '../../../shared/project-picker/project-picker';

@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
    TuiRadio,
    TuiSelect,
    ProjectPicker,
  ],
  selector: 'kn-token-create-dialog',
  styleUrl: './token-create-dialog.scss',
  templateUrl: './token-create-dialog.html',
})
export class TokenCreateDialog {
  private readonly api = inject(TokenApi);
  private readonly projectApi = inject(ProjectApi);
  private readonly auth = inject(Auth);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context =
    injectContext<TuiDialogContext<CreatedAccessToken, { mcpOff?: boolean } | undefined>>();
  protected readonly mcpOff = this.context.data?.mcpOff === true;

  /** Only administrators may ask for the provisioning scope; the server refuses it to anyone else. */
  protected readonly admin = computed(() => this.auth.me()?.admin === true);

  protected readonly expiryOptions = TOKEN_EXPIRY_DAYS;
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(TOKEN_NAME_MAX)],
    }),
    expiresInDays: new FormControl(DEFAULT_TOKEN_EXPIRY_DAYS, { nonNullable: true }),
    mcp: new FormControl(!this.mcpOff, { nonNullable: true }),
    api: new FormControl(this.mcpOff, { nonNullable: true }),
    scim: new FormControl(false, { nonNullable: true }),
    level: new FormControl<TokenLevel>('WRITE', { nonNullable: true }),
    projectIds: new FormControl<number[]>([], {
      nonNullable: true,
      validators: [Validators.maxLength(TOKEN_PROJECTS_MAX)],
    }),
  });
  protected readonly levels = TOKEN_LEVELS;
  /** Projects a token may be limited to: those the user is a member of and the public ones. */
  protected readonly projects = signal<ProjectSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverError = signal<string | null>(null);

  private readonly nameInput = viewChild.required('nameInput', {
    read: ElementRef<HTMLInputElement>,
  });
  private readonly firstScope = viewChild.required('firstScope', {
    read: ElementRef<HTMLInputElement>,
  });
  private readonly projectsBlock = viewChild.required('projectsBlock', {
    read: ElementRef<HTMLElement>,
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  /**
   * A name over the limit is flagged while typing, an empty one only after a submit. There is no
   * maxlength attribute, because it cut the name off without telling the user.
   */
  protected readonly nameError = computed(() => {
    this.values();
    const control = this.form.controls.name;
    if (control.hasError('maxlength')) {
      return validationMessage(this.transloco, control.errors);
    }
    if (!this.submitted()) {
      return null;
    }
    return control.value.trim() === ''
      ? this.transloco.translate('validation.required')
      : validationMessage(this.transloco, control.errors);
  });
  protected readonly scopeError = computed(() => {
    this.values();
    return this.submitted() && this.selectedScopes().length === 0
      ? this.transloco.translate('tokens.create.scopeRequired')
      : null;
  });

  protected readonly projectsError = computed(() => {
    this.values();
    return this.submitted() && this.form.controls.projectIds.hasError('maxlength')
      ? this.transloco.translate('tokens.create.projects.tooMany', { max: TOKEN_PROJECTS_MAX })
      : null;
  });

  protected readonly expiryLabel = (days: number): string =>
    this.transloco.translate('tokens.create.expiryDays', { days });
  protected readonly unknownProject = (id: number): string =>
    this.transloco.translate('tokens.create.projects.unknown', { id });

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
    // Without the list the picker only offers its "none" text; the token can still be created for every project.
    this.projectApi.readable(this.transloco.getActiveLang()).subscribe({
      next: (projects) => this.projects.set(projects),
      error: () => this.projects.set([]),
    });
    // A provisioning token works on accounts, not projects: the server refuses it with a project list, and the
    // directory has to write. The chosen projects and level come back when the scope is unticked.
    let keptProjects: number[] = [];
    let keptLevel: TokenLevel = 'WRITE';
    this.form.controls.scim.valueChanges.pipe(takeUntilDestroyed()).subscribe((scim) => {
      const { projectIds, level } = this.form.controls;
      if (scim) {
        keptProjects = projectIds.value;
        keptLevel = level.value;
        projectIds.setValue([]);
        projectIds.disable();
        level.setValue('WRITE');
        level.disable();
      } else {
        projectIds.setValue(keptProjects);
        projectIds.enable();
        level.setValue(keptLevel);
        level.enable();
      }
    });
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    this.serverError.set(null);
    const scopes = this.selectedScopes();
    const name = this.form.controls.name.value.trim();
    const { level, projectIds } = this.form.getRawValue();
    if (this.loading()) {
      return;
    }
    if (this.form.invalid || !name || scopes.length === 0) {
      this.focusFirstError();
      return;
    }
    this.loading.set(true);
    this.api
      .create({
        name,
        expiresInDays: this.form.controls.expiresInDays.value,
        scopes,
        level,
        projectIds,
      })
      .subscribe({
        next: (token) => this.context.completeWith(token),
        error: (error: unknown) => {
          this.loading.set(false);
          const { code } = apiError(error);
          if (code === 'TOKEN_LIMIT_REACHED' || code === 'PROJECT_NOT_FOUND') {
            this.serverError.set(errorMessage(this.transloco, code));
            return;
          }
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('tokens.create.failed'),
            })
            .subscribe();
        },
      });
  }

  /** The submit button keeps the focus otherwise, away from what needs fixing. */
  private focusFirstError(): void {
    if (this.nameError()) {
      this.nameInput().nativeElement.focus();
    } else if (this.scopeError()) {
      this.firstScope().nativeElement.focus();
    } else if (this.projectsError()) {
      this.projectsBlock().nativeElement.querySelector('input')?.focus();
    }
  }

  private selectedScopes(): TokenScope[] {
    const { mcp, api, scim } = this.form.getRawValue();
    const scopes: TokenScope[] = [];
    if (mcp) {
      scopes.push('kanop.mcp');
    }
    if (api) {
      scopes.push('kanop.api');
    }
    if (scim && this.admin()) {
      scopes.push('kanop.scim');
    }
    return scopes;
  }
}
