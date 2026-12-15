// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../core/api-error';

/**
 * The card that asks for an e-mail address to mail a link to (password reset, new activation link). The answer is
 * the same for every address, so a sent request only shows the confirmation. Texts come from the `texts` key prefix
 * (title, subtitle, email, submit, confirmation, failed), test ids from the `testIds` prefix. Content marked
 * `knNotice` shows above the field; other content below the card's form.
 */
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
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiTitle,
  ],
  selector: 'kn-email-request',
  styleUrl: './email-request.scss',
  templateUrl: './email-request.html',
})
export class EmailRequest {
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly texts = input.required<string>();
  readonly testIds = input.required<string>();
  readonly send = input.required<(email: string) => Observable<void>>();

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly sent = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly emailError = computed(() => {
    this.values();
    const errors = this.form.controls.email.errors;
    if (!this.submitted() || !errors) {
      return null;
    }
    return this.transloco.translate(
      errors['required'] ? 'validation.required' : 'validation.email',
    );
  });

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.send()(this.form.getRawValue().email.trim()).subscribe({
      next: () => {
        this.loading.set(false);
        this.sent.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate(this.texts() + '.failed'),
          })
          .subscribe();
      },
    });
  }
}
