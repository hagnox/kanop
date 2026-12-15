// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Auth } from '../../../core/auth/auth';
import { HasUnsavedChanges } from '../../../core/routing/unsaved-changes-guard';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';
import { PageHeader } from '../../../shared/page-header/page-header';
import { LinkedAccounts } from '../../account/linked-accounts/linked-accounts';
import { ProfilePassword } from '../../profile/profile-password/profile-password';

/** Settings > Security: how the user signs in, the password and the linked SSO accounts. */
@Component({
  imports: [LinkedAccounts, PageHeader, ProfilePassword, TranslocoPipe],
  selector: 'kn-security-settings',
  styleUrl: './security-settings.scss',
  templateUrl: './security-settings.html',
})
export class SecuritySettings implements HasUnsavedChanges {
  protected readonly user = inject(Auth).me;
  protected readonly crumbs = settingsCrumbs('security');
  protected readonly heading = settingsLabel('security');
  private readonly password = viewChild(ProfilePassword);

  hasUnsavedChanges(): boolean {
    return this.password()?.hasUnsavedChanges() ?? false;
  }
}
