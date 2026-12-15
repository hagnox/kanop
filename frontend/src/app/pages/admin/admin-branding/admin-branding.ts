// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiNotification, TuiTitle } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { BrandingAdminApi } from '../../../core/admin/branding-admin-api';
import { apiError } from '../../../core/api-error';
import { BrandTheme, derivePalette } from '../../../core/branding/brand-palette';
import {
  BRANDING_DIR_VARIABLE,
  BRANDING_ITEMS,
  BRANDING_ITEM_FILES,
  BRANDING_SETTINGS_EXAMPLE,
  BrandingItem,
  BrandingSetup,
} from '../../../model/branding';
import { BrandingPreview } from '../branding-preview/branding-preview';
import { BrandingSwatches } from '../branding-swatches/branding-swatches';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

type Notice = { key: string; appearance: 'info' | 'positive' | 'warning' | 'negative' };

/**
 * Administration > Branding, read only: the branding folder as the server read it at startup,
 * where each item comes from, why a file was refused, the derived colours and a preview in both
 * themes, and how to set the folder up.
 */
@Component({
  imports: [
    PageHeader,
    BrandingPreview,
    BrandingSwatches,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiNotification,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-admin-branding',
  styleUrls: ['../admin-page.scss', './admin-branding.scss'],
  templateUrl: './admin-branding.html',
})
export class AdminBranding {
  protected readonly crumbs = settingsCrumbs('branding');
  protected readonly heading = settingsLabel('branding');
  private readonly api = inject(BrandingAdminApi);

  protected readonly itemNames = BRANDING_ITEMS;
  protected readonly itemFiles = BRANDING_ITEM_FILES;
  protected readonly variable = BRANDING_DIR_VARIABLE;
  protected readonly example = BRANDING_SETTINGS_EXAMPLE;
  protected readonly themes: readonly BrandTheme[] = ['light', 'dark'];
  protected readonly placeholders = [1, 2, 3, 4];
  protected readonly setup = signal<BrandingSetup | null>(null);
  protected readonly loading = signal(true);
  protected readonly failureCode = signal<string | null>(null);

  protected readonly palette = computed(() =>
    derivePalette(this.setup()?.branding.brandColor ?? null),
  );

  protected readonly folderNotice = computed<Notice | null>(() => {
    const setup = this.setup();
    if (!setup) {
      return null;
    }
    if (!setup.folder) {
      return { key: 'admin.branding.notice.noFolder', appearance: 'info' };
    }
    if (setup.folderError) {
      return { key: 'admin.branding.notice.folderError', appearance: 'negative' };
    }
    if (this.refused() > 0) {
      return { key: 'admin.branding.notice.refused', appearance: 'warning' };
    }
    return { key: 'admin.branding.notice.applied', appearance: 'positive' };
  });

  protected readonly refused = computed(() => {
    const items = this.setup()?.items;
    return items ? BRANDING_ITEMS.filter((name) => items[name].error).length : 0;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failureCode.set(null);
    this.api.get().subscribe({
      next: (setup) => {
        this.setup.set(setup);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.failureCode.set(apiError(error).code);
        this.loading.set(false);
      },
    });
  }

  protected appearance(item: BrandingItem): 'positive' | 'negative' | 'neutral' {
    if (item.error) {
      return 'negative';
    }
    return item.source === 'FILE' ? 'positive' : 'neutral';
  }

  protected sourceKey(item: BrandingItem): string {
    if (item.error) {
      return 'admin.branding.source.refused';
    }
    return item.source === 'FILE' ? 'admin.branding.source.file' : 'admin.branding.source.default';
  }
}
