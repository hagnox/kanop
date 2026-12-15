// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiPassword } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ACCOUNT_VALIDATORS } from '../../../core/auth/account-fields';
import { Auth } from '../../../core/auth/auth';
import { takeLinkToken } from '../../../core/auth/link-token';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

type Field = 'password' | 'confirm';

@Component({
  imports: [
    PreferencesSwitch,
    ReactiveFormsModule,
    RouterLink,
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
    TuiLink,
    TuiNotification,
    TuiPassword,
    TuiTitle,
  ],
  selector: 'kn-reset-password',
  styleUrl: './reset-password.scss',
  templateUrl: './reset-password.html',
})
export class ResetPassword {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly token = takeLinkToken();
  protected readonly form = new FormGroup({
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, ...ACCOUNT_VALIDATORS.password],
    }),
    confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly invalidToken = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly errors = computed<Record<Field, string | null>>(() => {
    this.values();
    if (!this.submitted()) {
      return { password: null, confirm: null };
    }
    const { password, confirm } = this.form.controls;
    return {
      password: this.passwordError(password.errors),
      confirm: confirm.hasError('required')
        ? this.transloco.translate('validation.required')
        : password.value !== confirm.value
          ? this.transloco.translate('reset.mismatch')
          : null,
    };
  });

  protected submit(): void {
    this.submitted.set(true);
    this.invalidToken.set(false);
    const errors = this.errors();
    if (!this.token || errors.password || errors.confirm || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.auth.confirmPasswordReset(this.token, this.form.getRawValue().password).subscribe({
      next: () => {
        this.loading.set(false);
        this.notifications
          .open(this.transloco.translate('reset.success'), { appearance: 'positive' })
          .subscribe();
        void this.router.navigateByUrl('/login');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const { code } = apiError(error);
        if (code === 'INVALID_RESET_TOKEN') {
          this.invalidToken.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate('reset.failed'),
          })
          .subscribe();
      },
    });
  }

  private passwordError(errors: Record<string, { requiredLength?: number }> | null): string | null {
    if (!errors) {
      return null;
    }
    if (errors['required']) {
      return this.transloco.translate('validation.required');
    }
    if (errors['minlength']) {
      return this.transloco.translate('validation.minlength', {
        min: errors['minlength'].requiredLength,
      });
    }
    if (errors['maxlength']) {
      return this.transloco.translate('validation.maxlength', {
        max: errors['maxlength'].requiredLength,
      });
    }
    return null;
  }
}
