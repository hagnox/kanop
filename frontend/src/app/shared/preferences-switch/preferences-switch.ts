// SPDX-License-Identifier: AGPL-3.0-only
import { Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiIcon } from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';
import { LANGUAGES, Language, LanguageService } from '../../core/i18n/language';
import { THEMES, THEME_ICONS, Theme } from '../../core/theme/theme';

@Component({
  imports: [TranslocoPipe, TuiIcon, TuiSegmented],
  selector: 'kn-preferences-switch',
  styleUrl: './preferences-switch.scss',
  templateUrl: './preferences-switch.html',
  host: { '[class.floating]': 'floating()' },
})
export class PreferencesSwitch {
  private readonly language = inject(LanguageService);
  private readonly theme = inject(Theme);

  readonly floating = input(false, { transform: booleanAttribute });

  protected readonly languages = LANGUAGES;
  protected readonly activeLanguage = computed(() => LANGUAGES.indexOf(this.language.active()));
  protected readonly themes = THEMES;
  protected readonly themeIcons = THEME_ICONS;
  protected readonly activeTheme = computed(() => THEMES.indexOf(this.theme.mode()));

  protected selectLanguage(index: number): void {
    const lang: Language | undefined = LANGUAGES[index];
    if (lang) {
      this.language.use(lang);
    }
  }

  protected selectTheme(index: number): void {
    const mode = THEMES[index];
    if (mode) {
      this.theme.use(mode);
    }
  }
}
