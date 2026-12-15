// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiDataList, TuiDropdown, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { TuiChevron, TuiSelect } from '@taiga-ui/kit';
import { TuiCardLarge, TuiForm } from '@taiga-ui/layout';
import {
  LANGUAGES,
  LANGUAGE_NAMES,
  LanguagePreference,
  LanguageService,
} from '../../../core/i18n/language';
import { THEMES, THEME_ICONS, Theme, ThemeMode } from '../../../core/theme/theme';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

@Component({
  imports: [
    PageHeader,
    FormsModule,
    TranslocoPipe,
    TuiCardLarge,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiForm,
    TuiLabel,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-profile-preferences',
  styleUrl: './profile-preferences.scss',
  templateUrl: './profile-preferences.html',
})
export class ProfilePreferences {
  protected readonly crumbs = settingsCrumbs('display');
  protected readonly heading = settingsLabel('display');
  private readonly transloco = inject(TranslocoService);
  protected readonly language = inject(LanguageService);
  protected readonly theme = inject(Theme);

  protected readonly themes = THEMES;
  protected readonly themeIcons = THEME_ICONS;
  protected readonly languages = LANGUAGES;
  protected readonly languageNames = LANGUAGE_NAMES;

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly themeLabel = computed(() => {
    this.translation();
    return (mode: ThemeMode): string => this.transloco.translate(`shell.theme.${mode}`);
  });
  protected readonly languageLabel = computed(() => {
    this.translation();
    return (preference: LanguagePreference): string =>
      preference === 'system'
        ? this.transloco.translate('profile.preferences.languageSystem')
        : LANGUAGE_NAMES[preference];
  });

  protected selectTheme(mode: ThemeMode | null): void {
    if (mode) {
      this.theme.use(mode);
    }
  }

  protected selectLanguage(preference: LanguagePreference | null): void {
    if (preference && preference !== this.language.preference()) {
      this.language.use(preference);
    }
  }
}
