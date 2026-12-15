// SPDX-License-Identifier: AGPL-3.0-only
import { ValidatorFn, Validators } from '@angular/forms';
import { TranslocoService } from '@jsverse/transloco';
import { ApiError } from '../../model/user';

/** Same bounds as the backend `PasswordPolicy`. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

/** Client side of the backend account constraints (`@AccountUsername`, `@AccountEmail`...). */
export const ACCOUNT_VALIDATORS = {
  username: [
    Validators.required,
    Validators.minLength(3),
    Validators.maxLength(50),
    Validators.pattern(/^[A-Za-z0-9._-]+$/),
  ],
  email: [Validators.required, Validators.email, Validators.maxLength(255)],
  name: [Validators.required, Validators.maxLength(100)],
  /** Size only, so an optional password can use it; add `Validators.required` when required. */
  password: [Validators.minLength(PASSWORD_MIN), Validators.maxLength(PASSWORD_MAX)],
} satisfies Record<string, ValidatorFn[]>;

const FIELD_OF_CODE: Record<string, string> = {
  USERNAME_TAKEN: 'username',
  EMAIL_TAKEN: 'email',
};

/** Account form errors the backend reports for one field: taken username or email, validation fields. */
export function accountServerErrors(
  transloco: TranslocoService,
  { code, fields }: ApiError,
): Record<string, string> {
  const field = FIELD_OF_CODE[code];
  if (field) {
    return { [field]: transloco.translate(`errors.${code}`) };
  }
  return code === 'VALIDATION_ERROR' && fields ? fields : {};
}
