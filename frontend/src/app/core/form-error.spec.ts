// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { validationMessage } from './form-error';

describe('validationMessage', () => {
  const transloco = {
    translate: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  } as unknown as TranslocoService;

  it('returns null without errors', () => {
    expect(validationMessage(transloco, null)).toBeNull();
    expect(validationMessage(transloco, {})).toBeNull();
  });

  it('maps required, maxlength and pattern errors', () => {
    expect(validationMessage(transloco, { required: true })).toBe('validation.required');
    expect(
      validationMessage(transloco, { maxlength: { requiredLength: 5, actualLength: 9 } }),
    ).toBe('validation.maxlength:{"max":5}');
    expect(validationMessage(transloco, { pattern: {} })).toBe('validation.pattern');
  });

  it('maps email and minlength errors', () => {
    expect(validationMessage(transloco, { email: true })).toBe('validation.email');
    expect(
      validationMessage(transloco, { minlength: { requiredLength: 12, actualLength: 3 } }),
    ).toBe('validation.minlength:{"min":12}');
  });

  it('uses the given pattern key', () => {
    expect(validationMessage(transloco, { pattern: {} }, 'validation.custom')).toBe(
      'validation.custom',
    );
  });

  it('gives required priority over other errors', () => {
    expect(validationMessage(transloco, { pattern: {}, required: true })).toBe(
      'validation.required',
    );
  });
});
