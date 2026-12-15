// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { SettingsAccess } from './settings-access';
import { SETTINGS_SECTIONS, SettingsSectionId, settingsSection } from './settings-sections';

/**
 * Opens a settings page (route `data.settings`, a registry id) only with the right its section
 * asks for; otherwise the first page of its group opens when the user may see it (Scripts turned
 * off -> Users), else the settings hub.
 */
export const settingsGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const access = inject(SettingsAccess);
  const section = settingsSection(route.data['settings'] as SettingsSectionId);
  const first = SETTINGS_SECTIONS.find((other) => other.scope === section.scope)!;
  return access.allowed(section.right).pipe(
    switchMap((allowed) => {
      if (allowed) {
        return of(true);
      }
      const fallback = first.right === section.right ? of(false) : access.allowed(first.right);
      return fallback.pipe(
        map((firstAllowed) => router.parseUrl(firstAllowed ? first.url : '/settings')),
      );
    }),
  );
};
