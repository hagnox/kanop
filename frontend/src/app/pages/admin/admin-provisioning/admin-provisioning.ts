// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { TuiButtonCopy } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { appAddress } from '../../../core/app-url';
import { Auth } from '../../../core/auth/auth';
import { docsUrl } from '../../../model/apps';
import { PROVISIONING_DOCS_PATH, SCIM_PATH } from '../../../model/provisioning';
import { PageHeader } from '../../../shared/page-header/page-header';
import {
  settingsCrumbs,
  settingsLabel,
  settingsUrl,
} from '../../../core/settings/settings-sections';

/** Administration > Provisioning: how a directory (Entra ID, Okta) connects to the SCIM server. Read only. */
@Component({
  imports: [
    PageHeader,
    RouterLink,
    TranslocoPipe,
    TuiButtonCopy,
    TuiCardLarge,
    TuiHeader,
    TuiLink,
    TuiTitle,
  ],
  selector: 'kn-admin-provisioning',
  styleUrls: ['../admin-page.scss', '../admin-cards.scss', './admin-provisioning.scss'],
  templateUrl: './admin-provisioning.html',
})
export class AdminProvisioning {
  protected readonly crumbs = settingsCrumbs('provisioning');
  protected readonly heading = settingsLabel('provisioning');
  private readonly auth = inject(Auth);
  private readonly transloco = inject(TranslocoService);

  protected readonly scimUrl = appAddress(inject(DOCUMENT), SCIM_PATH);
  protected readonly tokensPage = settingsUrl('tokens');

  /** Null while the server configuration is unknown or names no documentation. */
  protected readonly docs = computed(() => {
    const base = this.auth.config()?.docsUrl;
    return base ? docsUrl(base, PROVISIONING_DOCS_PATH, this.transloco.getActiveLang()) : null;
  });

  constructor() {
    if (!this.auth.config()) {
      this.auth.loadConfig().subscribe({ error: () => undefined });
    }
  }
}
