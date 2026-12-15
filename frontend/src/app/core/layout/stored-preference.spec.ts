// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { DISPLAY_MODES, storedDisplayMode } from './display-mode';
import { storedFlag } from './stored-preference';

describe('storedPreference', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const flag = (fallback: boolean) =>
    TestBed.runInInjectionContext(() => storedFlag('kn-test-flag', fallback));

  it('starts from the fallback and remembers a change', () => {
    const value = flag(true);
    expect(value()).toBe(true);
    value.set(false);
    TestBed.tick();
    expect(localStorage.getItem('kn-test-flag')).toBe('false');
    expect(flag(true)()).toBe(false);
  });

  it('ignores an unknown stored text', () => {
    localStorage.setItem('kn-test-flag', 'maybe');
    expect(flag(true)()).toBe(true);
  });

  it('keeps working when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const value = flag(false);
    value.set(true);
    expect(() => TestBed.tick()).not.toThrow();
    expect(value()).toBe(true);
  });

  it('reads a display mode only among the allowed ones', () => {
    localStorage.setItem('kn-display-mode-test', 'grid');
    const mode = TestBed.runInInjectionContext(() =>
      storedDisplayMode('test', DISPLAY_MODES, 'small'),
    );
    expect(mode()).toBe('grid');
    localStorage.setItem('kn-display-mode-other', 'cards');
    const other = TestBed.runInInjectionContext(() =>
      storedDisplayMode('other', ['list', 'small'], 'small'),
    );
    expect(other()).toBe('small');
  });
});
