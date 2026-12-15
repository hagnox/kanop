// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';
import { PageHeader } from '../../../shared/page-header/page-header';
import { TagCatalog } from '../../../shared/tag-catalog/tag-catalog';

/** Settings > Instance > Tags: the global tags every project can use. */
@Component({
  imports: [PageHeader, TagCatalog, TranslocoPipe],
  selector: 'kn-admin-tags',
  styleUrls: ['../admin-page.scss', './admin-tags.scss'],
  templateUrl: './admin-tags.html',
})
export class AdminTags {
  protected readonly crumbs = settingsCrumbs('tags');
  protected readonly heading = settingsLabel('tags');
}
