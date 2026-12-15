// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TitleStrategy, provideRouter } from '@angular/router';
import { TRANSLOCO_TRANSPILER, provideTransloco } from '@jsverse/transloco';
import { TUI_DARK_MODE_KEY, provideTaiga, tuiNotificationOptionsProvider } from '@taiga-ui/core';
import { tuiLanguageSwitcher } from '@taiga-ui/i18n';
import { THEME_STORAGE_KEY } from './core/theme/theme';
import { Branding } from './core/branding/branding';
import { AlertPlacement } from './core/notifications/alert-placement';
import { BrandedTranspiler } from './core/branding/branded-transpiler';
import { provideDateFormat } from './core/i18n/date-format';
import { LanguageService } from './core/i18n/language';
import { unauthorizedInterceptor } from './core/auth/unauthorized-interceptor';
import { appUrlInterceptor } from './core/app-url-interceptor';
import { withXsrfCookie } from './core/auth/xsrf';
import { clientIdInterceptor } from './core/events/client-id-interceptor';
import { EventsSession } from './core/events/events-session';
import { TranslatedTitleStrategy } from './core/title/translated-title-strategy';
import { routes } from './app.routes';
import { TranslocoHttpLoader } from './transloco-loader';
import { instanceKey } from './core/instance-key';
import { provideTextSanitizer } from './core/security/text-sanitizer';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideTaiga(),
    provideTextSanitizer(),
    provideDateFormat(),
    { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
    tuiNotificationOptionsProvider({
      block: 'end',
      inline: 'end',
      autoClose: (appearance) => (appearance === 'negative' ? 8000 : 3000),
    }),
    { provide: TUI_DARK_MODE_KEY, useFactory: () => instanceKey(THEME_STORAGE_KEY) },
    tuiLanguageSwitcher(async (language) => {
      switch (language) {
        case 'french':
          return import('@taiga-ui/i18n/languages/french');
        default:
          return import('@taiga-ui/i18n/languages/english');
      }
    }),
    provideHttpClient(
      withXsrfCookie(),
      withInterceptors([clientIdInterceptor, unauthorizedInterceptor, appUrlInterceptor]),
    ),
    provideTransloco({
      config: {
        availableLangs: ['en', 'fr'],
        defaultLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslocoHttpLoader,
    }),
    { provide: TRANSLOCO_TRANSPILER, useExisting: BrandedTranspiler },
    provideAppInitializer(() => inject(LanguageService).init()),
    provideAppInitializer(() => inject(Branding).load()),
    provideAppInitializer(() => inject(AlertPlacement).start()),
    provideAppInitializer(() => {
      inject(EventsSession);
    }),
  ],
};
