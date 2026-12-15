// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiLabel, TuiNotificationService } from '@taiga-ui/core';
import { TuiSkeleton, TuiSwitch } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { LanguageService } from '../../../core/i18n/language';
import { PreferencesApi } from '../../../core/preferences/preferences-api';
import { Preferences } from '../../../model/preferences';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

@Component({
  imports: [
    PageHeader,
    FormsModule,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiLabel,
    TuiSkeleton,
    TuiSwitch,
  ],
  selector: 'kn-notification-settings',
  styleUrl: './notification-settings.scss',
  templateUrl: './notification-settings.html',
})
export class NotificationSettings {
  protected readonly crumbs = settingsCrumbs('notifications');
  protected readonly heading = settingsLabel('notifications');
  private readonly api = inject(PreferencesApi);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly preferences = signal<Preferences | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly failureMessage = signal('');
  protected readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly saving = signal(false);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.get().subscribe({
      next: (preferences) => {
        this.preferences.set(preferences);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failureMessage.set(errorMessage(this.transloco, apiError(error).code));
        this.failed.set(true);
      },
    });
  }

  protected setEmailNotifications(emailNotifications: boolean): void {
    const previous = this.preferences();
    if (!previous || this.saving()) {
      return;
    }
    this.preferences.set({ ...previous, emailNotifications });
    this.saving.set(true);
    this.api.update({ emailNotifications, language: this.language.active() }).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.preferences.set(saved);
        this.notifications
          .open(this.transloco.translate('preferences.saved'), { appearance: 'positive' })
          .subscribe();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.preferences.set(previous);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }
}
