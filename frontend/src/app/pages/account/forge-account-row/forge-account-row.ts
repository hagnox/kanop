// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiError, TuiHint, TuiIcon, TuiInput, TuiLabel } from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import {
  FORGE_ICON,
  FORGE_LOGIN_MAX,
  FORGE_LOGIN_PATTERN,
  MyForgeAccount,
} from '../../../model/scm';

/** One forge connection of the profile: the linked account and its state, or the form to link one. */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiError,
    TuiHint,
    TuiIcon,
    TuiInput,
    TuiLabel,
  ],
  selector: 'kn-forge-account-row',
  styleUrl: './forge-account-row.scss',
  templateUrl: './forge-account-row.html',
})
export class ForgeAccountRow {
  private readonly transloco = inject(TranslocoService);

  readonly entry = input.required<MyForgeAccount>();
  readonly busy = input(false);
  /** Translated message of the last refused link, shown under the field. */
  readonly serverError = input<string | null>(null);
  readonly linkRequested = output<string>();
  readonly unlinkRequested = output<void>();

  protected readonly icon = FORGE_ICON;
  protected readonly loginMax = FORGE_LOGIN_MAX;
  protected readonly form = new FormGroup({
    login: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(FORGE_LOGIN_MAX),
        Validators.pattern(FORGE_LOGIN_PATTERN),
      ],
    }),
  });
  private readonly login = this.form.controls.login;
  /** The form is open while no account is linked, and after "Change" until the entry changes. */
  protected readonly editing = linkedSignal(() => this.entry().account === null);
  private readonly submitted = signal(false);
  private readonly value = toSignal(this.login.valueChanges.pipe(startWith('')));

  protected readonly testId = computed(() => `kn-forge-account-${this.entry().connectionId}`);
  /** Bitbucket Cloud looks accounts up by their Atlassian account id only, not by nickname. */
  protected readonly byAccountId = computed(() => this.entry().forge === 'BITBUCKET_CLOUD');
  protected readonly loginError = computed(() => {
    this.value();
    if (!this.submitted()) {
      return this.serverError();
    }
    if (this.login.value.trim() === '') {
      return this.transloco.translate('forgeAccounts.loginRequired');
    }
    if (this.login.invalid) {
      return this.transloco.translate('forgeAccounts.loginInvalid');
    }
    return this.serverError();
  });

  protected startChange(): void {
    this.login.setValue(this.byAccountId() ? '' : (this.entry().account?.login ?? ''));
    this.submitted.set(false);
    this.editing.set(true);
  }

  protected cancel(): void {
    this.submitted.set(false);
    this.editing.set(false);
  }

  protected submit(): void {
    this.submitted.set(true);
    this.login.setValue(this.login.value.trim());
    if (this.login.invalid || this.busy()) {
      return;
    }
    this.linkRequested.emit(this.login.value);
  }
}
