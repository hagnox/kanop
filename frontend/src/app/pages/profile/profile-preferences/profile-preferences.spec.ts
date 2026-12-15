// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_DARK_MODE, TUI_DARK_MODE_KEY, provideTaiga } from '@taiga-ui/core';
import { LanguageService } from '../../../core/i18n/language';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { THEME_STORAGE_KEY } from '../../../core/theme/theme';
import { ProfilePreferences } from './profile-preferences';

describe('ProfilePreferences', () => {
  let fixture: ComponentFixture<ProfilePreferences>;
  const portal = (testId: string) =>
    document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    localStorage.removeItem('kn-lang');
    await TestBed.configureTestingModule({
      imports: [
        ProfilePreferences,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { profile: { preferences: { languageSystem: 'System' } } },
            fr: { profile: { preferences: { languageSystem: 'Système' } } },
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        { provide: TUI_DARK_MODE_KEY, useValue: THEME_STORAGE_KEY },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ProfilePreferences);
    mountPortals();
    await fixture.whenStable();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).match(() => true);
    localStorage.removeItem('kn-lang');
    vi.restoreAllMocks();
  });

  const languageSelect = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="kn-profile-preferences-language-select"]',
    )!;

  async function open(select: string): Promise<void> {
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>(`[data-testid="${select}"]`)!
      .click();
    await fixture.whenStable();
    await settlePortals();
  }

  async function choose(select: string, option: string): Promise<void> {
    await open(select);
    portal(option)!.click();
    await settlePortals();
    await fixture.whenStable();
  }

  it('offers the three themes with their icons and stores the choice', async () => {
    await open('kn-profile-preferences-theme-select');
    for (const mode of ['system', 'light', 'dark']) {
      expect(portal(`kn-profile-preferences-theme-${mode}-option`)).toBeTruthy();
    }
    portal('kn-profile-preferences-theme-dark-option')!.click();
    await settlePortals();
    expect(TestBed.inject(TUI_DARK_MODE)()).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('true');

    await choose(
      'kn-profile-preferences-theme-select',
      'kn-profile-preferences-theme-system-option',
    );
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('switches the language from the language select, each language under its own name', async () => {
    const use = vi.spyOn(TestBed.inject(LanguageService), 'use');
    await open('kn-profile-preferences-language-select');
    expect(portal('kn-profile-preferences-language-fr-option')?.textContent?.trim()).toBe(
      'Français',
    );
    expect(portal('kn-profile-preferences-language-fr-option')?.getAttribute('lang')).toBe('fr');
    portal('kn-profile-preferences-language-fr-option')!.click();
    await settlePortals();
    expect(use).toHaveBeenCalledWith('fr');
  });

  it('offers System first, selected for a new user, then each language under its own name', async () => {
    expect(languageSelect().value).toBe('System');
    await open('kn-profile-preferences-language-select');
    const options = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid^="kn-profile-preferences-language-"][data-testid$="-option"]',
      ),
    ];
    expect(options.map((option) => option.dataset['testid'])).toEqual([
      'kn-profile-preferences-language-system-option',
      'kn-profile-preferences-language-en-option',
      'kn-profile-preferences-language-fr-option',
    ]);
    expect(options[0].textContent?.trim()).toBe('System');
    expect(options[0].hasAttribute('lang')).toBe(false);
  });

  it('goes back to System after a chosen language', async () => {
    const language = TestBed.inject(LanguageService);
    await choose(
      'kn-profile-preferences-language-select',
      'kn-profile-preferences-language-fr-option',
    );
    expect(localStorage.getItem('kn-lang')).toBe('fr');
    expect(languageSelect().value).toBe('Français');

    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB');
    const use = vi.spyOn(language, 'use');
    await choose(
      'kn-profile-preferences-language-select',
      'kn-profile-preferences-language-system-option',
    );
    expect(use).toHaveBeenCalledWith('system');
    expect(language.preference()).toBe('system');
    expect(localStorage.getItem('kn-lang')).toBeNull();
    expect(language.active()).toBe('en');
    expect(languageSelect().value).toBe('System');
  });
});
