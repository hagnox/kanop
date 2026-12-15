// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject, signal } from '@angular/core';
import { TUI_DARK_MODE, TUI_DARK_MODE_KEY } from '@taiga-ui/core';

export const THEMES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEMES)[number];

export const THEME_STORAGE_KEY = 'kn-theme';

export const THEME_ICONS: Readonly<Record<ThemeMode, string>> = {
  system: '@tui.monitor',
  light: '@tui.sun',
  dark: '@tui.moon',
};

@Service()
export class Theme {
  private readonly darkMode = inject(TUI_DARK_MODE);
  private readonly key = inject(TUI_DARK_MODE_KEY);

  readonly mode = signal<ThemeMode>(this.stored());

  use(mode: ThemeMode): void {
    this.mode.set(mode);
    try {
      if (mode === 'system') {
        this.darkMode.reset();
      } else {
        this.darkMode.set(mode === 'dark');
      }
    } catch {
      // storage can be blocked; the choice then lasts for the session only
    }
  }

  private stored(): ThemeMode {
    try {
      const value = localStorage.getItem(this.key);
      return value === 'true' ? 'dark' : value === 'false' ? 'light' : 'system';
    } catch {
      return 'system';
    }
  }
}
