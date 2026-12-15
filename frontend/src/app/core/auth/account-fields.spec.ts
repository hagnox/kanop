// SPDX-License-Identifier: AGPL-3.0-only
import { FormControl } from '@angular/forms';
import { TranslocoService } from '@jsverse/transloco';
import { ACCOUNT_VALIDATORS, accountServerErrors } from './account-fields';

describe('account fields', () => {
  const transloco = { translate: (key: string) => `t:${key}` } as unknown as TranslocoService;

  it('checks a username like the backend', () => {
    const control = new FormControl('', ACCOUNT_VALIDATORS.username);
    expect(control.errors?.['required']).toBeTruthy();
    control.setValue('ab');
    expect(control.errors?.['minlength']).toBeTruthy();
    control.setValue('bad name');
    expect(control.errors?.['pattern']).toBeTruthy();
    control.setValue('alice.doe-2');
    expect(control.errors).toBeNull();
  });

  it('accepts an empty optional password and checks its length otherwise', () => {
    const control = new FormControl('', ACCOUNT_VALIDATORS.password);
    expect(control.errors).toBeNull();
    control.setValue('short');
    expect(control.errors?.['minlength']).toBeTruthy();
  });

  it('maps the taken codes to their field', () => {
    expect(accountServerErrors(transloco, { code: 'USERNAME_TAKEN' })).toEqual({
      username: 't:errors.USERNAME_TAKEN',
    });
    expect(accountServerErrors(transloco, { code: 'EMAIL_TAKEN' })).toEqual({
      email: 't:errors.EMAIL_TAKEN',
    });
  });

  it('keeps the validation fields and ignores other codes', () => {
    expect(
      accountServerErrors(transloco, { code: 'VALIDATION_ERROR', fields: { email: 'bad' } }),
    ).toEqual({ email: 'bad' });
    expect(accountServerErrors(transloco, { code: 'FORBIDDEN' })).toEqual({});
  });
});
