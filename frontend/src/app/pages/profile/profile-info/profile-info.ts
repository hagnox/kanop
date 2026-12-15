// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
import { TuiBadge, TuiButtonLoading, TuiPassword } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ACCOUNT_VALIDATORS, accountServerErrors } from '../../../core/auth/account-fields';
import { Auth } from '../../../core/auth/auth';
import { validationMessage } from '../../../core/form-error';
import { HasUnsavedChanges } from '../../../core/routing/unsaved-changes-guard';
import { settingsUrl } from '../../../core/settings/settings-sections';
import { ProfileUpdate, User, userName } from '../../../model/user';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';
import { ProfilePhoto } from '../profile-photo/profile-photo';
import { PageHeader } from '../../../shared/page-header/page-header';

type Field = keyof ProfileUpdate;

/**
 * The profile (legacy profile dialog, General tab), who the user is: names, e-mail and photo, the
 * only place to change them. The password is under Settings > Security.
 */
@Component({
  imports: [
    PageHeader,
    ProfilePhoto,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiError,
    TuiForm,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiLink,
    TuiNotification,
    TuiPassword,
    TuiTitle,
    UserAvatar,
  ],
  selector: 'kn-profile-info',
  styleUrl: './profile-info.scss',
  templateUrl: './profile-info.html',
})
export class ProfileInfo implements HasUnsavedChanges {
  private readonly auth = inject(Auth);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly securityPage = settingsUrl('security');

  protected readonly user = this.auth.me;
  protected readonly displayName = computed(() => {
    const user = this.user();
    return user ? userName(user) : '';
  });

  protected readonly form = new FormGroup({
    firstName: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.name }),
    lastName: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.name }),
    email: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.email }),
    currentPassword: new FormControl('', { nonNullable: true }),
  });
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  /** The pending e-mail change action under way, so that only its button shows the loader. */
  protected readonly pendingAction = signal<'resend' | 'cancel' | null>(null);
  private readonly serverErrors = signal<Partial<Record<Field, string>>>({});
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  /** Without a password the backend refuses a self-service e-mail change: an administrator makes it. */
  protected readonly emailLocked = computed(() => this.user()?.passwordSet === false);
  /** Same normalisation as the backend: the password is asked only for a real change of address. */
  protected readonly emailChanged = computed(() => {
    this.values();
    const user = this.user();
    return !!user && this.form.controls.email.value.trim().toLowerCase() !== user.email;
  });
  protected readonly dirty = computed(() => {
    this.values();
    return this.form.dirty;
  });
  protected readonly errors = computed<Record<Field, string | null>>(() => {
    this.values();
    const submitted = this.submitted();
    const server = this.serverErrors();
    const message = (field: Field) =>
      (submitted && validationMessage(this.transloco, this.form.controls[field].errors)) ||
      server[field] ||
      null;
    const passwordMissing =
      submitted && this.emailChanged() && !this.form.controls.currentPassword.value;
    return {
      firstName: message('firstName'),
      lastName: message('lastName'),
      email: message('email'),
      currentPassword: passwordMissing
        ? validationMessage(this.transloco, { required: true })
        : server.currentPassword || null,
    };
  });

  constructor() {
    // A refreshed user (sign in, save) refills the form unless it is being edited.
    effect(() => {
      const user = this.user();
      if (user && untracked(() => !this.form.dirty)) {
        this.fill(user);
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected save(): void {
    this.submitted.set(true);
    this.serverErrors.set({});
    if (this.form.invalid || this.errors().currentPassword || this.saving() || !this.form.dirty) {
      return;
    }
    this.saving.set(true);
    const { firstName, lastName, email, currentPassword } = this.form.getRawValue();
    const profile: ProfileUpdate = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
    };
    const emailChanged = this.emailChanged();
    if (emailChanged) {
      profile.currentPassword = currentPassword;
    }
    this.auth.updateProfile(profile).subscribe({
      next: (user) => {
        this.saving.set(false);
        this.submitted.set(false);
        this.fill(user);
        const message =
          emailChanged && user.pendingEmail
            ? this.transloco.translate('profile.info.emailPending', { email: user.pendingEmail })
            : this.transloco.translate('profile.info.saved');
        this.notifications.open(message, { appearance: 'positive' }).subscribe();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const failure = apiError(error);
        if (failure.code === 'INVALID_PASSWORD') {
          this.serverErrors.set({ currentPassword: errorMessage(this.transloco, failure.code) });
          return;
        }
        this.serverErrors.set(accountServerErrors(this.transloco, failure));
        this.notifications
          .open(errorMessage(this.transloco, failure.code), {
            appearance: 'negative',
            label: this.transloco.translate('profile.info.saveFailed'),
          })
          .subscribe();
      },
    });
  }

  protected resendEmailChange(): void {
    this.pendingAction.set('resend');
    this.auth.resendEmailChange().subscribe({
      next: () => this.pendingDone('profile.info.pendingResent'),
      error: (error: unknown) => this.pendingFailed(error),
    });
  }

  protected cancelEmailChange(): void {
    this.pendingAction.set('cancel');
    this.auth.cancelEmailChange().subscribe({
      next: () => this.pendingDone('profile.info.pendingCanceled'),
      error: (error: unknown) => this.pendingFailed(error),
    });
  }

  private pendingDone(key: string): void {
    this.pendingAction.set(null);
    this.notifications.open(this.transloco.translate(key), { appearance: 'positive' }).subscribe();
  }

  private pendingFailed(error: unknown): void {
    this.pendingAction.set(null);
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), {
        appearance: 'negative',
        label: this.transloco.translate('profile.info.pendingFailed'),
      })
      .subscribe();
  }

  private fill(user: User): void {
    this.form.reset({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      currentPassword: '',
    });
  }
}
