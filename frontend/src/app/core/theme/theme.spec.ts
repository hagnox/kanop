// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TUI_DARK_MODE, TUI_DARK_MODE_KEY } from '@taiga-ui/core';
import { THEME_STORAGE_KEY, Theme } from './theme';

function setup(): { theme: Theme; dark: () => boolean } {
  TestBed.configureTestingModule({
    providers: [{ provide: TUI_DARK_MODE_KEY, useValue: THEME_STORAGE_KEY }],
  });
  const darkMode = TestBed.inject(TUI_DARK_MODE);
  return { theme: TestBed.inject(Theme), dark: () => darkMode() };
}

describe('Theme', () => {
  beforeEach(() => localStorage.removeItem(THEME_STORAGE_KEY));
  afterEach(() => localStorage.removeItem(THEME_STORAGE_KEY));

  it('defaults to the system preference', () => {
    const { theme } = setup();
    expect(theme.mode()).toBe('system');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('pins dark and light and stores the preference', () => {
    const { theme, dark } = setup();
    theme.use('dark');
    expect(theme.mode()).toBe('dark');
    expect(dark()).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('true');
    theme.use('light');
    expect(dark()).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('false');
  });

  it('returns to the system preference and clears the storage', () => {
    const { theme } = setup();
    theme.use('dark');
    theme.use('system');
    expect(theme.mode()).toBe('system');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('restores the stored preference', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'true');
    const { theme } = setup();
    expect(theme.mode()).toBe('dark');
  });
});
