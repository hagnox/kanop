// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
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
import { Observable, startWith } from 'rxjs';
import { AdminUsersApi } from '../../../core/admin/admin-users-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { ACCOUNT_VALIDATORS, accountServerErrors } from '../../../core/auth/account-fields';
import { guardDiscard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import { AdminUser } from '../../../model/user';

export interface UserFormDialogData {
  /** Null to create an account. */
  user: AdminUser | null;
}

type Field = 'username' | 'firstName' | 'lastName' | 'email' | 'password';

const FIELDS: readonly Field[] = ['username', 'firstName', 'lastName', 'email', 'password'];

/** Create or edit an account; the optional password is offered at creation only. */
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
  selector: 'kn-user-form-dialog',
  styleUrl: './user-form-dialog.scss',
  templateUrl: './user-form-dialog.html',
})
export class UserFormDialog {
  private readonly api = inject(AdminUsersApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<AdminUser, UserFormDialogData>>();
  private readonly user = this.context.data.user;
  protected readonly editing = this.user !== null;

  protected readonly form = new FormGroup({
    username: new FormControl(this.user?.username ?? '', {
      nonNullable: true,
      validators: ACCOUNT_VALIDATORS.username,
    }),
    firstName: new FormControl(this.user?.firstName ?? '', {
      nonNullable: true,
      validators: ACCOUNT_VALIDATORS.name,
    }),
    lastName: new FormControl(this.user?.lastName ?? '', {
      nonNullable: true,
      validators: ACCOUNT_VALIDATORS.name,
    }),
    email: new FormControl(this.user?.email ?? '', {
      nonNullable: true,
      validators: ACCOUNT_VALIDATORS.email,
    }),
    password: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.password }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  private readonly serverErrors = signal<Record<string, string>>({});
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly errors = computed<Record<Field, string | null>>(() => {
    this.values();
    const submitted = this.submitted();
    const server = this.serverErrors();
    const result = {} as Record<Field, string | null>;
    for (const field of FIELDS) {
      result[field] =
        (submitted && validationMessage(this.transloco, this.form.controls[field].errors)) ||
        server[field] ||
        null;
    }
    return result;
  });

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    this.serverErrors.set({});
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.save().subscribe({
      next: (saved) => this.context.completeWith(saved),
      error: (error: unknown) => {
        this.loading.set(false);
        const failure = apiError(error);
        const fieldErrors = accountServerErrors(this.transloco, failure);
        this.serverErrors.set(fieldErrors);
        if (Object.keys(fieldErrors).length) {
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, failure.code), {
            appearance: 'negative',
            label: this.transloco.translate('admin.users.form.failed'),
          })
          .subscribe();
      },
    });
  }

  private save(): Observable<AdminUser> {
    const { username, firstName, lastName, email, password } = this.form.getRawValue();
    const fields = {
      username: username.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
    };
    if (this.user) {
      return this.api.update(this.user.id, fields);
    }
    return this.api.create(password ? { ...fields, password } : fields);
  }
}
