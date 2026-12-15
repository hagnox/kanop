// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoService } from '@jsverse/transloco';
import { ScmFormErrors } from './scm-form-errors';

const failure = (code: string, fields?: Record<string, string>) =>
  new HttpErrorResponse({ status: 422, error: { code, fields } });

describe('ScmFormErrors', () => {
  let errors: ScmFormErrors;

  beforeEach(() => {
    const dictionary: Record<string, string> = {
      'errors.SCM_FORGE_REPOSITORY_NOT_FOUND': 'Not found.',
      'errors.UNKNOWN': 'Unknown.',
    };
    errors = new ScmFormErrors({
      translate: (key: string) => dictionary[key] ?? key,
    } as unknown as TranslocoService);
  });

  it('places a coded error on its field', () => {
    const result = errors.record(failure('SCM_FORGE_REPOSITORY_NOT_FOUND'));
    expect(result).toEqual({ code: 'SCM_FORGE_REPOSITORY_NOT_FOUND', target: 'path' });
    expect(errors.message('path')).toBe('Not found.');
    expect(errors.message('name')).toBeNull();
  });

  it('places a validation error through its field name', () => {
    expect(errors.record(failure('VALIDATION_ERROR', { fullPath: 'bad' })).target).toBe('path');
  });

  it('reports no target for codes shown as a toast, and clears', () => {
    expect(errors.record(failure('FORBIDDEN')).target).toBeNull();
    expect(errors.message('path')).toBeNull();
    errors.record(failure('SCM_FORGE_REPOSITORY_NOT_FOUND'));
    errors.clear('name');
    expect(errors.message('path')).toBe('Not found.');
    errors.clear('path');
    expect(errors.message('path')).toBeNull();
  });
});
