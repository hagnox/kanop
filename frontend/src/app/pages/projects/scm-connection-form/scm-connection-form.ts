// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiPassword,
  TuiSelect,
  TuiSwitch,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { Observable, startWith } from 'rxjs';
import { errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { DiscardGuard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import {
  ConnectionFormValue,
  baseUrlField,
  createConnectionRequest,
  secretsLostByAddress,
  updateConnectionRequest,
} from '../../../core/scm/connection-request';
import { ScmApi } from '../../../core/scm/scm-api';
import { ScmErrorTarget } from '../../../core/scm/scm-errors';
import { ScmFormErrors } from '../../../core/scm/scm-form-errors';
import {
  PUBLIC_FORGE_URL,
  SCM_LIMITS,
  SCM_TYPES,
  ScmConnection,
  ScmType,
} from '../../../model/scm';

/**
 * Create or edit one forge connection. Both secrets are write-only: the form never receives
 * them, only whether one is stored. On edit a blank field keeps the stored value and the API
 * token is removed through its own switch. A new address deletes the stored secrets on the
 * server: the form warns while it is typed and asks before saving.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiPassword,
    TuiSelect,
    TuiSwitch,
  ],
  selector: 'kn-scm-connection-form',
  styleUrl: './scm-connection-form.scss',
  templateUrl: './scm-connection-form.html',
})
export class ScmConnectionForm {
  private readonly api = inject(ScmApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  /** Null for a new connection. */
  readonly connection = input<ScmConnection | null>(null);
  readonly saved = output<ScmConnection>();
  readonly cancelled = output<void>();
  /** A server configuration problem (encryption key) that belongs to the whole section. */
  readonly sectionError = output<string>();

  protected readonly types = SCM_TYPES;
  protected readonly limits = SCM_LIMITS;
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverErrors = new ScmFormErrors(this.transloco);
  protected readonly form = new FormGroup({
    type: new FormControl<ScmType>('GITHUB', { nonNullable: true }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(SCM_LIMITS.name)],
    }),
    baseUrl: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(SCM_LIMITS.baseUrl)],
    }),
    apiCredential: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(SCM_LIMITS.credential)],
    }),
    removeCredential: new FormControl(false, { nonNullable: true }),
    webhookSecret: new FormControl('', { nonNullable: true }),
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly isNew = computed(() => this.connection() === null);
  protected readonly selectedType = computed<ScmType>(() => {
    this.values();
    return this.form.controls.type.value;
  });
  protected readonly publicUrl = computed(() => PUBLIC_FORGE_URL[this.selectedType()]);
  /** Gitea and Forgejo have no public instance: the connection names its server. */
  protected readonly selfHosted = computed(() => this.publicUrl() === null);
  protected readonly removing = computed(() => {
    this.values();
    return this.form.controls.removeCredential.value;
  });
  protected readonly typeLabel = computed(() => {
    this.translation();
    return (type: ScmType): string => this.transloco.translate(`scm.type.${type}`);
  });
  /** Saving this edit would delete a stored secret (new address, secret not typed again). */
  protected readonly secretsAtRisk = computed(() => {
    this.values();
    const connection = this.connection();
    return connection !== null && secretsLostByAddress(connection, this.form.getRawValue());
  });
  protected readonly nameError = computed(() => this.fieldError('name'));
  protected readonly baseUrlError = computed(() => this.fieldError('baseUrl'));
  protected readonly typeError = computed(() => this.serverError('type'));
  protected readonly credentialError = computed(() => this.fieldError('apiCredential'));
  protected readonly secretError = computed(() => {
    this.values();
    const server = this.serverErrors.message('webhookSecret');
    if (server) {
      return server;
    }
    if (!this.submitted()) {
      return null;
    }
    const { webhookSecret } = this.form.getRawValue();
    return this.secretLengthError(webhookSecret.trim());
  });

  constructor() {
    effect(() => this.reset(this.connection()));
    this.form.controls.type.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((type) => this.applyBaseUrlRule(type));
  }

  protected fieldChanged(target: ScmErrorTarget): void {
    this.serverErrors.clear(target);
  }

  /** Cancel asks before throwing away what was typed, as the other settings forms do. */
  protected cancel(): void {
    const guard = new DiscardGuard(this.dialogs, this.transloco);
    guard.watch(() => this.form.dirty);
    guard.subscribe((discard) => {
      if (discard) {
        this.cancelled.emit();
      }
    });
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.saving() || this.form.invalid || this.secretError()) {
      return;
    }
    const value: ConnectionFormValue = this.form.getRawValue();
    const connection = this.connection();
    if (connection === null) {
      this.send(this.api.createConnection(this.projectId(), createConnectionRequest(value)));
      return;
    }
    const update = this.api.updateConnection(
      this.projectId(),
      connection.id,
      updateConnectionRequest(value),
    );
    if (!this.secretsAtRisk()) {
      this.send(update);
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'scm.form.addressChangeTitle',
      'scm.form.addressChangeConfirm',
      { name: connection.name },
      'scm.form.addressChangeYes',
      'primary-destructive',
    ).subscribe(() => this.send(update));
  }

  private send(call: Observable<ScmConnection>): void {
    this.saving.set(true);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.notifications
          .open(
            this.transloco.translate(
              saved.secretsCleared ? 'scm.connections.savedReenter' : 'scm.connections.saved',
            ),
            { appearance: saved.secretsCleared ? 'warning' : 'positive' },
          )
          .subscribe();
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code, target } = this.serverErrors.record(error);
        if (target === 'section') {
          this.sectionError.emit(code);
        } else if (target === null) {
          this.notifications
            .open(errorMessage(this.transloco, code), { appearance: 'negative' })
            .subscribe();
        }
      },
    });
  }

  private secretLengthError(secret: string): string | null {
    if (secret === '' && this.isNew()) {
      return this.transloco.translate('validation.required');
    }
    if (secret === '') {
      return null;
    }
    if (secret.length < SCM_LIMITS.webhookSecretMin) {
      return this.transloco.translate('validation.minlength', {
        min: SCM_LIMITS.webhookSecretMin,
      });
    }
    return secret.length > SCM_LIMITS.webhookSecretMax
      ? this.transloco.translate('validation.maxlength', { max: SCM_LIMITS.webhookSecretMax })
      : null;
  }

  private serverError(target: ScmErrorTarget): string | null {
    return this.serverErrors.message(target);
  }

  private fieldError(name: 'name' | 'baseUrl' | 'apiCredential'): string | null {
    this.values();
    const server = name === 'apiCredential' ? null : this.serverError(name);
    if (server) {
      return server;
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors)
      : null;
  }

  private applyBaseUrlRule(type: ScmType): void {
    const baseUrl = this.form.controls.baseUrl;
    if (PUBLIC_FORGE_URL[type] === null) {
      baseUrl.addValidators(Validators.required);
    } else {
      baseUrl.removeValidators(Validators.required);
    }
    baseUrl.updateValueAndValidity({ emitEvent: false });
  }

  private reset(connection: ScmConnection | null): void {
    this.form.reset({
      type: connection?.type ?? 'GITHUB',
      name: connection?.name ?? '',
      baseUrl: connection ? baseUrlField(connection) : '',
      apiCredential: '',
      removeCredential: false,
      webhookSecret: '',
    });
    this.applyBaseUrlRule(this.form.controls.type.value);
    if (connection) {
      this.form.controls.type.disable({ emitEvent: false });
    } else {
      this.form.controls.type.enable({ emitEvent: false });
    }
    this.submitted.set(false);
    this.serverErrors.clear();
  }
}
