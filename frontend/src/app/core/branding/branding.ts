// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Service, computed, effect, inject, signal } from '@angular/core';
import { Observable, catchError, firstValueFrom, map, of, tap } from 'rxjs';
import { BrandingSettings } from '../../model/branding';
import { applyFavicon, applyPalette } from './brand-document';
import { BrandTheme, derivePalette } from './brand-palette';
import { APP_NAME } from './brand';

/** What `GET /api/v1/branding` answers on an instance nobody branded. */
export const DEFAULT_BRANDING: BrandingSettings = {
  productName: APP_NAME,
  brandColor: null,
  loginMessage: null,
  logoDark: null,
  logoLight: null,
  favicon: null,
};

/**
 * Logo URL for a surface of the given theme, null for the Kanop mark: the light logo on light
 * surfaces, else the dark one (the header bar is always dark).
 */
export function logoFor(
  theme: BrandTheme,
  dark: string | null,
  light: string | null,
): string | null {
  return theme === 'light' ? (light ?? dark) : dark;
}

/**
 * The organisation branding, read once at start (app initializer) and replaced after an
 * administrator changes it: the page title, header and login page read it, and the brand colour
 * and favicon are applied to the document whenever it changes.
 */
@Service()
export class Branding {
  private readonly http = inject(HttpClient);
  private readonly state = signal<BrandingSettings>(DEFAULT_BRANDING);

  readonly settings = this.state.asReadonly();
  readonly productName = computed(() => this.state().productName);
  readonly palette = computed(() => derivePalette(this.state().brandColor));

  constructor() {
    const document = inject(DOCUMENT);
    effect(() => applyPalette(document, this.palette()));
    effect(() => applyFavicon(document, this.state().favicon?.url ?? null));
  }

  /** Reads the branding and applies it; a failure reaches the caller. */
  fetch(): Observable<BrandingSettings> {
    return this.http
      .get<BrandingSettings>('/api/v1/branding')
      .pipe(tap((settings) => this.state.set(settings)));
  }

  /** `fetch` for the app initializer: the Kanop defaults stay when the branding cannot be read. */
  load(): Promise<void> {
    return firstValueFrom(
      this.fetch().pipe(
        map(() => undefined),
        catchError(() => of(undefined)),
      ),
    );
  }

  set(settings: BrandingSettings): void {
    this.state.set(settings);
  }
}
