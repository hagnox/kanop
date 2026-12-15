// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TUI_DARK_MODE,
  TuiButton,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiPassword } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm } from '@taiga-ui/layout';
import { Subscription, forkJoin, startWith, switchMap, take } from 'rxjs';
import { apiError, errorMessage, retryAfterSeconds } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { Branding, logoFor } from '../../../core/branding/branding';
import { appUrl } from '../../../core/app-url';
import { isSameOrigin } from '../../../core/same-origin';
import { SsoProvider } from '../../../model/user';
import { LoginBrand } from '../../../shared/login-brand/login-brand';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

@Component({
  imports: [
    LoginBrand,
    PreferencesSwitch,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiError,
    TuiForm,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiLink,
    TuiPassword,
  ],
  selector: 'kn-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(TuiNotificationService);
  private failure?: Subscription;
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dark = inject(TUI_DARK_MODE);
  protected readonly branding = inject(Branding);
  protected readonly logo = computed(() => {
    const { logoDark, logoLight } = this.branding.settings();
    return logoFor(this.dark() ? 'dark' : 'light', logoDark?.url ?? null, logoLight?.url ?? null);
  });

  protected readonly form = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly registrationEnabled = computed(
    () => this.auth.config()?.registrationEnabled ?? false,
  );

  protected readonly providers = computed<SsoProvider[]>(() => {
    const config = this.auth.config();
    return [...(config?.oidcProviders ?? []), ...(config?.saml2Providers ?? [])];
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly usernameError = computed(() => this.requiredError('username'));
  protected readonly passwordError = computed(() => this.requiredError('password'));

  constructor() {
    this.auth
      .loadConfig()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
    this.notifySsoError();
  }

  protected ssoLogin(provider: SsoProvider): void {
    const url = appUrl(provider.loginUrl);
    if (isSameOrigin(url)) {
      this.assignLocation(url);
    }
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    const { username, password } = this.form.getRawValue();
    this.auth.login(username, password).subscribe({
      next: ({ redirectUrl }) => {
        this.loading.set(false);
        if (redirectUrl && isSameOrigin(redirectUrl)) {
          this.assignLocation(redirectUrl);
          return;
        }
        void this.router.navigateByUrl(this.returnUrl());
      },
      error: (error: unknown) => {
        this.loading.set(false);
        // Unsubscribing closes the previous toast, so repeated failures do not stack and hide the lockout message.
        this.failure?.unsubscribe();
        this.failure = this.notifications
          .open(this.failureMessage(error), {
            appearance: 'negative',
            label: this.transloco.translate('login.failed'),
          })
          .subscribe();
      },
    });
  }

  // RATE_LIMITED: the password was not checked, and Retry-After gives the wait in seconds.
  private failureMessage(error: unknown): string {
    const { code } = apiError(error);
    const seconds = code === 'RATE_LIMITED' ? retryAfterSeconds(error) : null;
    return seconds === null
      ? errorMessage(this.transloco, code)
      : this.transloco.translate('login.throttled', {
          minutes: Math.max(1, Math.ceil(seconds / 60)),
        });
  }

  protected assignLocation(url: string): void {
    window.location.assign(url);
  }

  private notifySsoError(): void {
    const code = this.route.snapshot.queryParamMap.get('error');
    if (code !== 'sso' && code !== 'sso_not_linked' && code !== 'account_disabled') {
      return;
    }
    forkJoin([
      this.transloco.selectTranslate(`login.sso.errors.${code}`).pipe(take(1)),
      this.transloco.selectTranslate('login.failed').pipe(take(1)),
    ])
      .pipe(
        switchMap(([message, label]) =>
          this.notifications.open(message, { appearance: 'negative', label }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private returnUrl(): string {
    const value = this.route.snapshot.queryParamMap.get('returnUrl');
    return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')
      ? value
      : '/projects';
  }

  private requiredError(name: 'username' | 'password'): string | null {
    this.values();
    return this.submitted() && this.form.controls[name].hasError('required')
      ? this.transloco.translate('validation.required')
      : null;
  }
}
