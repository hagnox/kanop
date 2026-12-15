// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TranslocoService } from '@jsverse/transloco';
import { errorMessage, retryAfterSeconds } from './api-error';

describe('errorMessage', () => {
  const dictionary: Record<string, string> = {
    'errors.FORBIDDEN': 'Not allowed',
    'errors.UNKNOWN': 'Something went wrong',
    'errors.DEPENDENCY_NOT_PLANNED': 'It depends on "{{story}}"',
  };
  const transloco = {
    translate: (key: string, params?: Record<string, string>) =>
      (dictionary[key] ?? key).replace('{{story}}', params?.['story'] ?? ''),
  } as unknown as TranslocoService;

  it('returns the translation of a known code', () => {
    expect(errorMessage(transloco, 'FORBIDDEN')).toBe('Not allowed');
  });

  it('puts the values of an API error into its text', () => {
    expect(
      errorMessage(transloco, { code: 'DEPENDENCY_NOT_PLANNED', params: { story: 'Login' } }),
    ).toBe('It depends on "Login"');
  });

  it('falls back to the generic message for an unknown code, never a raw key', () => {
    expect(errorMessage(transloco, 'SOMETHING_NEW')).toBe('Something went wrong');
  });
});

describe('retryAfterSeconds', () => {
  const refused = (retryAfter?: string) =>
    new HttpErrorResponse({
      status: 429,
      headers:
        retryAfter === undefined
          ? new HttpHeaders()
          : new HttpHeaders({ 'Retry-After': retryAfter }),
    });

  it('reads a delay in seconds', () => {
    expect(retryAfterSeconds(refused('120'))).toBe(120);
  });

  it('ignores a missing header, a date and anything that is not an HTTP error', () => {
    expect(retryAfterSeconds(refused())).toBeNull();
    expect(retryAfterSeconds(refused('Wed, 21 Oct 2026 07:28:00 GMT'))).toBeNull();
    expect(retryAfterSeconds(new Error('offline'))).toBeNull();
  });
});
