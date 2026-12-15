// SPDX-License-Identifier: AGPL-3.0-only
import { takeLinkToken } from '../../../core/auth/link-token';
import { InvitationApi } from '../../../core/invitation/invitation-api';
import { InvitationPreview } from '../../../model/invitation';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { TuiButtonLoading, TuiPassword } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ACCOUNT_VALIDATORS, accountServerErrors } from '../../../core/auth/account-fields';
import { Auth } from '../../../core/auth/auth';
import { Branding } from '../../../core/branding/branding';
import { LanguageService } from '../../../core/i18n/language';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

type Field = 'username' | 'email' | 'password' | 'firstName' | 'lastName';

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
  selector: 'kn-register',
  styleUrl: './register.scss',
  templateUrl: './register.html',
})
export class Register {
  private readonly auth = inject(Auth);
  private readonly invitations = inject(InvitationApi);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly productName = inject(Branding).productName;

  protected readonly form = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: ACCOUNT_VALIDATORS.username,
    }),
    email: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.email }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, ...ACCOUNT_VALIDATORS.password],
    }),
    firstName: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.name }),
    lastName: new FormControl('', { nonNullable: true, validators: ACCOUNT_VALIDATORS.name }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  /** The address of an accepted registration, which now waits for its activation link. */
  protected readonly registeredEmail = signal<string | null>(null);
  protected readonly resending = signal(false);
  protected readonly resent = signal(false);
  protected readonly serverErrors = signal<Record<string, string>>({});
  private readonly invitationToken = takeLinkToken();
  /** The invitation of the link that opened the page: it fixes the address and opens a closed registration. */
  protected readonly invitation = signal<InvitationPreview | null>(null);
  protected readonly invitationInvalid = signal(false);
  /** Registered with an invitation: the account is active at once. */
  protected readonly joined = signal(false);
  protected readonly registrationEnabled = computed(
    () => (this.auth.config()?.registrationEnabled ?? true) || this.invitation() !== null,
  );
  protected readonly needsApproval = computed(
    () => this.auth.config()?.registrationNeedsApproval ?? false,
  );

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly errors = computed<Record<Field, string | null>>(() => {
    this.values();
    const submitted = this.submitted();
    const server = this.serverErrors();
    const result = {} as Record<Field, string | null>;
    for (const name of Object.keys(this.form.controls) as Field[]) {
      result[name] = (submitted && this.clientError(name)) || server[name] || null;
    }
    return result;
  });

  constructor() {
    this.auth
      .loadConfig()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
    if (this.invitationToken) {
      this.invitations
        .preview(this.invitationToken)
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (invitation) => {
            this.invitation.set(invitation);
            this.form.controls.email.setValue(invitation.email);
            this.form.controls.email.disable();
          },
          error: () => this.invitationInvalid.set(true),
        });
    }
  }

  protected submit(): void {
    this.submitted.set(true);
    this.serverErrors.set({});
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    const invited = this.invitation() !== null;
    const request = {
      ...this.form.getRawValue(),
      language: this.language.active(),
      ...(invited && this.invitationToken ? { invitationToken: this.invitationToken } : {}),
    };
    this.auth.register(request).subscribe({
      next: () => {
        this.loading.set(false);
        this.joined.set(invited);
        this.registeredEmail.set(request.email.trim());
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const failure = apiError(error);
        this.serverErrors.set(accountServerErrors(this.transloco, failure));
        this.notifications
          .open(errorMessage(this.transloco, failure.code), {
            appearance: 'negative',
            label: this.transloco.translate('register.failed'),
          })
          .subscribe();
      },
    });
  }

  protected resend(): void {
    const email = this.registeredEmail();
    if (!email || this.resending()) {
      return;
    }
    this.resending.set(true);
    this.auth.resendVerification(email).subscribe({
      next: () => {
        this.resending.set(false);
        this.resent.set(true);
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('register.resendFailed'),
          })
          .subscribe();
      },
    });
  }

  private clientError(name: Field): string | null {
    const errors = this.form.controls[name].errors;
    if (!errors) {
      return null;
    }
    if (errors['required']) {
      return this.transloco.translate('validation.required');
    }
    if (errors['email']) {
      return this.transloco.translate('validation.email');
    }
    if (errors['pattern']) {
      return this.transloco.translate('validation.pattern');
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
