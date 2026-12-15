// SPDX-License-Identifier: AGPL-3.0-only
import { ValidationErrors } from '@angular/forms';
import { TranslocoService } from '@jsverse/transloco';

export function validationMessage(
  transloco: TranslocoService,
  errors: ValidationErrors | null,
  patternKey = 'validation.pattern',
): string | null {
  if (!errors) {
    return null;
  }
  if (errors['required']) {
    return transloco.translate('validation.required');
  }
  if (errors['email']) {
    return transloco.translate('validation.email');
  }
  if (errors['minlength']) {
    return transloco.translate('validation.minlength', { min: errors['minlength'].requiredLength });
  }
  if (errors['maxlength']) {
    return transloco.translate('validation.maxlength', { max: errors['maxlength'].requiredLength });
  }
  if (errors['pattern']) {
    return transloco.translate(patternKey);
  }
  return null;
}
