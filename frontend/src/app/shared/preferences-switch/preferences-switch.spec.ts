// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_DARK_MODE, TUI_DARK_MODE_KEY, provideTaiga } from '@taiga-ui/core';
import { LanguageService } from '../../core/i18n/language';
import { THEME_STORAGE_KEY } from '../../core/theme/theme';
import { PreferencesSwitch } from './preferences-switch';

describe('PreferencesSwitch', () => {
  let fixture: ComponentFixture<PreferencesSwitch>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    localStorage.removeItem('kn-lang');
    await TestBed.configureTestingModule({
      imports: [
        PreferencesSwitch,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), { provide: TUI_DARK_MODE_KEY, useValue: THEME_STORAGE_KEY }],
    }).compileComponents();
    fixture = TestBed.createComponent(PreferencesSwitch);
    await fixture.whenStable();
  });

  it('offers both languages and the three themes', () => {
    expect(el('kn-preferences-language-en-button')).toBeTruthy();
    expect(el('kn-preferences-language-fr-button')).toBeTruthy();
    expect(el('kn-preferences-theme-system-button')).toBeTruthy();
    expect(el('kn-preferences-theme-light-button')).toBeTruthy();
    expect(el('kn-preferences-theme-dark-button')).toBeTruthy();
  });

  it('stores the theme choice', async () => {
    const dark = TestBed.inject(TUI_DARK_MODE);
    el('kn-preferences-theme-dark-button')!.click();
    await fixture.whenStable();
    expect(dark()).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('true');
    el('kn-preferences-theme-system-button')!.click();
    await fixture.whenStable();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('highlights the active language, also when it changes elsewhere', async () => {
    const active = (lang: string) =>
      el(`kn-preferences-language-${lang}-button`)!.classList.contains('tui-segmented_active');
    el('kn-preferences-language-fr-button')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(LanguageService).active()).toBe('fr');
    expect(localStorage.getItem('kn-lang')).toBe('fr');
    expect(active('fr')).toBe(true);

    TestBed.inject(LanguageService).use('en');
    await fixture.whenStable();
    expect(active('en')).toBe(true);
    expect(active('fr')).toBe(false);
  });
});
