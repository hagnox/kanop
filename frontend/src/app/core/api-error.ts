// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoService } from '@jsverse/transloco';
import { ApiError } from '../model/user';

export function apiError(error: unknown): ApiError {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error.code === 'string') {
    return error.error as ApiError;
  }
  return { code: 'UNKNOWN' };
}

/** The seconds of a `Retry-After` header given in seconds, null without one. */
export function retryAfterSeconds(error: unknown): number | null {
  const value = error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null;
  return value !== null && /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;
}

/** The text of an error code, or of an API error with the values its text names (a blocking story). */
export function errorMessage(transloco: TranslocoService, error: string | ApiError): string {
  const { code, params } = typeof error === 'string' ? { code: error, params: undefined } : error;
  const key = `errors.${code}`;
  const text = transloco.translate(key, params);
  return text && text !== key ? text : transloco.translate('errors.UNKNOWN');
}

/** The item no longer exists for this user: 404, or a `*_NOT_FOUND` code. */
export function isGone(error: unknown): boolean {
  return (
    (error instanceof HttpErrorResponse && error.status === 404) ||
    apiError(error).code.endsWith('_NOT_FOUND')
  );
}
