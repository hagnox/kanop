// SPDX-License-Identifier: AGPL-3.0-only
import { isValidPattern, referenceExample, referenceOf, unbroken } from './reference';

describe('reference patterns', () => {
  it('renders an example like KAN-42', () => {
    expect(referenceExample('{prefix}-{uid}', 'KAN', 42)).toBe('KAN-42');
    expect(referenceExample('{prefix}-T{uid}', 'KAN', 7)).toBe('KAN-T7');
    expect(referenceExample('#{uid}', 'KAN', 3)).toBe('#3');
  });

  it('accepts a pattern with {uid} once and {prefix} at most once', () => {
    expect(isValidPattern('{prefix}-{uid}')).toBe(true);
    expect(isValidPattern('US{uid}')).toBe(true);
  });

  it('refuses patterns the server would refuse', () => {
    expect(isValidPattern('')).toBe(false);
    expect(isValidPattern('{prefix}-')).toBe(false);
    expect(isValidPattern('{uid}{uid}')).toBe(false);
    expect(isValidPattern('{prefix}{prefix}-{uid}')).toBe(false);
    expect(isValidPattern('{uid} done')).toBe(false);
    expect(isValidPattern('{uid}' + 'x'.repeat(50))).toBe(false);
  });

  it('uses the settings of the project, else the defaults with the project key', () => {
    const settings = {
      effectivePrefix: 'APP',
      storyPattern: 'S-{uid}',
      taskPattern: '{prefix}/T{uid}',
    };
    expect(referenceOf(settings, 'KAN', 'STORY', 12)).toBe('S-12');
    expect(referenceOf(settings, 'KAN', 'TASK', 12)).toBe('APP/T12');
    expect(referenceOf(null, 'KAN', 'STORY', 12)).toBe('KAN-12');
    expect(referenceOf(null, 'KAN', 'TASK', 12)).toBe('KAN-T12');
  });

  it('keeps a reference on one line in a wrapping title', () => {
    expect(unbroken('KAN-T6')).toBe('KAN‑T6');
    expect(unbroken('#3')).toBe('#3');
  });
});
