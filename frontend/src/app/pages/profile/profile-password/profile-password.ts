// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiPassword } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ACCOUNT_VALIDATORS } from '../../../core/auth/account-fields';
import { Auth } from '../../../core/auth/auth';
import { validationMessage } from '../../../core/form-error';

type Field = 'current' | 'password' | 'confirm';

/** Password change of the profile (legacy profile dialog: current, new and confirmation). */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiError,
    TuiForm,
    TuiHeader,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiPassword,
    TuiTitle,
  ],
  selector: 'kn-profile-password',
  styleUrl: './profile-password.scss',
  templateUrl: './profile-password.html',
})
export class ProfilePassword {
  private readonly auth = inject(Auth);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, ...ACCOUNT_VALIDATORS.password],
    }),
    confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  private readonly wrongCurrent = signal(false);
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly errors = computed<Record<Field, string | null>>(() => {
    this.values();
    if (!this.submitted()) {
      return { current: null, password: null, confirm: null };
    }
    const { current, password, confirm } = this.form.controls;
    return {
      current:
        validationMessage(this.transloco, current.errors) ??
        (this.wrongCurrent() ? errorMessage(this.transloco, 'INVALID_PASSWORD') : null),
      password: validationMessage(this.transloco, password.errors),
      confirm:
        validationMessage(this.transloco, confirm.errors) ??
        (password.value !== confirm.value ? this.transloco.translate('reset.mismatch') : null),
    };
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected save(): void {
    this.submitted.set(true);
    this.wrongCurrent.set(false);
    const errors = this.errors();
    if (errors.current || errors.password || errors.confirm || this.saving()) {
      return;
    }
    this.saving.set(true);
    const { current, password } = this.form.getRawValue();
    this.auth.changePassword(current, password).subscribe({
      next: () => {
        this.saving.set(false);
        this.submitted.set(false);
        this.form.reset();
        this.notifications
          .open(this.transloco.translate('profile.password.saved'), { appearance: 'positive' })
          .subscribe();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (code === 'INVALID_PASSWORD') {
          this.wrongCurrent.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate('profile.password.saveFailed'),
          })
          .subscribe();
      },
    });
  }
}
