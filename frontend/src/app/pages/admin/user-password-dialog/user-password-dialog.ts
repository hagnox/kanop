// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  type TuiDialogContext,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiPassword } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { startWith } from 'rxjs';
import { AdminUsersApi } from '../../../core/admin/admin-users-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { ACCOUNT_VALIDATORS } from '../../../core/auth/account-fields';
import { guardDiscard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import { AdminUser } from '../../../model/user';

export interface UserPasswordDialogData {
  user: AdminUser;
}

/** An administrator sets a user's password; the backend revokes that user's tokens and sessions. */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiPassword,
  ],
  selector: 'kn-user-password-dialog',
  styleUrl: './user-password-dialog.scss',
  templateUrl: './user-password-dialog.html',
})
export class UserPasswordDialog {
  private readonly api = inject(AdminUsersApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<boolean, UserPasswordDialogData>>();
  protected readonly user = this.context.data.user;

  protected readonly form = new FormGroup({
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, ...ACCOUNT_VALIDATORS.password],
    }),
    confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly errors = computed(() => {
    this.values();
    if (!this.submitted()) {
      return { password: null, confirm: null };
    }
    const { password, confirm } = this.form.controls;
    return {
      password: validationMessage(this.transloco, password.errors),
      confirm:
        validationMessage(this.transloco, confirm.errors) ??
        (password.value !== confirm.value ? this.transloco.translate('reset.mismatch') : null),
    };
  });

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    const { password, confirm } = this.errors();
    if (password || confirm || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.api.setPassword(this.user.id, this.form.getRawValue().password).subscribe({
      next: () => this.context.completeWith(true),
      error: (error: unknown) => {
        this.loading.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('admin.users.password.failed'),
          })
          .subscribe();
      },
    });
  }
}
