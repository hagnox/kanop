// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TuiLanguageSwitcherService } from '@taiga-ui/i18n';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { Auth } from '../auth/auth';
import { PreferencesApi } from '../preferences/preferences-api';
import { instanceKey } from '../instance-key';

export const LANGUAGES = ['en', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

/** `system` follows the browser language, English when Kanop does not have it. */
export const LANGUAGE_PREFERENCES = ['system', ...LANGUAGES] as const;
export type LanguagePreference = (typeof LANGUAGE_PREFERENCES)[number];

/** Each language is offered under its own name, whatever the active one. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { en: 'English', fr: 'Français' };

const STORAGE_KEY = 'kn-lang';
const FALLBACK: Language = 'en';

@Service()
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly taiga = inject(TuiLanguageSwitcherService, { optional: true });
  private readonly auth = inject(Auth);
  private readonly preferences = inject(PreferencesApi);
  private syncedUser: number | null = null;

  /** Like the theme, System is stored as the absence of a choice, so new users get it. */
  private readonly chosen = signal<LanguagePreference>('system');
  readonly preference = this.chosen.asReadonly();

  readonly active = computed(() => this.transloco.activeLang() as Language);

  constructor() {
    // Mails are written in the user's language, so the server copy follows the app language:
    // once per signed-in user here, then on every switch in use().
    effect(() => {
      const user = this.auth.me();
      untracked(() => {
        if (!user) {
          this.syncedUser = null;
        } else if (this.syncedUser !== user.id) {
          this.syncedUser = user.id;
          this.syncServer();
        }
      });
    });

    const view = this.document.defaultView;
    const followBrowser = () => this.followBrowser();
    view?.addEventListener('languagechange', followBrowser);
    inject(DestroyRef).onDestroy(() => view?.removeEventListener('languagechange', followBrowser));
  }

  init(): void {
    this.chosen.set(this.stored() ?? 'system');
    this.apply(this.resolve(this.chosen()));
  }

  use(preference: LanguagePreference): void {
    this.chosen.set(preference);
    this.store(preference);
    this.switchTo(this.resolve(preference));
  }

  private followBrowser(): void {
    const lang = this.fromBrowser();
    if (this.chosen() === 'system' && lang !== this.active()) {
      this.switchTo(lang);
    }
  }

  private switchTo(lang: Language): void {
    this.apply(lang);
    if (this.auth.me()) {
      this.syncServer();
    }
  }

  private resolve(preference: LanguagePreference): Language {
    return preference === 'system' ? this.fromBrowser() : preference;
  }

  private apply(lang: Language): void {
    this.transloco.setActiveLang(lang);
    this.document.documentElement.lang = lang;
    this.taiga?.setLanguage(lang === 'fr' ? 'french' : 'english');
  }

  /** Best effort: a failure only means mails keep the previous language. */
  private syncServer(): void {
    const lang = this.active();
    this.preferences
      .get()
      .pipe(
        switchMap((current) =>
          current.language === lang
            ? EMPTY
            : this.preferences.update({ ...current, language: lang }),
        ),
        catchError(() => EMPTY),
      )
      .subscribe();
  }

  private store(preference: LanguagePreference): void {
    try {
      if (preference === 'system') {
        localStorage.removeItem(instanceKey(STORAGE_KEY));
      } else {
        localStorage.setItem(instanceKey(STORAGE_KEY), preference);
      }
    } catch {
      // storage can be blocked; the preference then lasts for the session only
    }
  }

  private stored(): Language | null {
    try {
      return this.parse(localStorage.getItem(instanceKey(STORAGE_KEY)));
    } catch {
      return null;
    }
  }

  /** Only the primary subtag counts: `fr-CA` is French, `frr` (North Frisian) is not. */
  private fromBrowser(): Language {
    return this.parse(navigator.language?.split('-')[0]?.toLowerCase()) ?? FALLBACK;
  }

  private parse(value: string | null | undefined): Language | null {
    return LANGUAGES.find((lang) => lang === value) ?? null;
  }
}
