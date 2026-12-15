// SPDX-License-Identifier: AGPL-3.0-only
import { scmSettings } from './testing';
import {
  keywordsErrors,
  normalizeKeywords,
  patternErrors,
  prefixErrors,
  settingsFormValue,
  settingsRequest,
} from './settings-request';

describe('settings request', () => {
  it('sends a blank prefix as null and normalizes keywords', () => {
    expect(
      settingsRequest({
        prefix: '  ',
        storyPattern: ' {prefix}-{uid} ',
        taskPattern: '{prefix}-T{uid}',
        closingKeywords: ['Fixes', ' closes ', 'fixes', ''],
        branchTemplate: ' feature/{ref}-{slug} ',
        commentOnReviews: true,
        releaseTagPattern: ' v{version} ',
      }),
    ).toEqual({
      prefix: null,
      storyPattern: '{prefix}-{uid}',
      taskPattern: '{prefix}-T{uid}',
      closingKeywords: ['fixes', 'closes'],
      branchTemplate: 'feature/{ref}-{slug}',
      commentOnReviews: true,
      releaseTagPattern: 'v{version}',
    });
  });

  it('keeps a typed prefix', () => {
    expect(settingsRequest({ ...settingsFormValue(scmSettings({ prefix: 'APP' })) }).prefix).toBe(
      'APP',
    );
  });

  it('fills the form with an empty prefix when the project key applies', () => {
    expect(settingsFormValue(scmSettings()).prefix).toBe('');
  });

  it('validates the prefix', () => {
    expect(prefixErrors('')).toBeNull();
    expect(prefixErrors('APP-1')).toBeNull();
    expect(prefixErrors('-bad')).toEqual({ pattern: true });
    expect(prefixErrors('A'.repeat(21))).toEqual({ maxlength: { requiredLength: 20 } });
  });

  it('validates the patterns', () => {
    expect(patternErrors('{prefix}-{uid}')).toBeNull();
    expect(patternErrors('')).toEqual({ required: true });
    expect(patternErrors('{prefix}-')).toEqual({ scmPattern: true });
  });

  it('validates the closing keywords', () => {
    expect(keywordsErrors(['fixes', 'résout'])).toBeNull();
    expect(keywordsErrors(['fix1'])).toEqual({ scmKeyword: true });
    expect(keywordsErrors(Array.from({ length: 31 }, (_, i) => 'k' + 'a'.repeat(i)))).toEqual({
      maxlength: { requiredLength: 30 },
    });
    expect(normalizeKeywords(['A', 'a'])).toEqual(['a']);
  });
});
