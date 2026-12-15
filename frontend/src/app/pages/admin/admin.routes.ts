// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/routing/unsaved-changes-guard';
import { settingsGuard } from '../../core/settings/settings-guard';
import { settingsLabel } from '../../core/settings/settings-sections';

/** Instance settings, under /settings/admin; the parent route lets administrators only in. */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'users' },
  {
    path: 'access',
    title: settingsLabel('access'),
    loadComponent: () => import('./admin-access/admin-access').then((m) => m.AdminAccess),
  },
  {
    path: 'tags',
    title: settingsLabel('tags'),
    loadComponent: () => import('./admin-tags/admin-tags').then((m) => m.AdminTags),
  },
  {
    path: 'users',
    title: settingsLabel('users'),
    loadComponent: () => import('./admin-users/admin-users').then((m) => m.AdminUsers),
  },
  {
    path: 'branding',
    title: settingsLabel('branding'),
    loadComponent: () => import('./admin-branding/admin-branding').then((m) => m.AdminBranding),
  },
  {
    path: 'audit',
    title: settingsLabel('audit'),
    loadComponent: () => import('./admin-audit/admin-audit').then((m) => m.AdminAudit),
  },
  {
    path: 'provisioning',
    title: settingsLabel('provisioning'),
    loadComponent: () =>
      import('./admin-provisioning/admin-provisioning').then((m) => m.AdminProvisioning),
  },
  {
    path: 'assistant',
    title: settingsLabel('assistant'),
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./admin-assistant/admin-assistant').then((m) => m.AdminAssistant),
  },
  {
    path: 'scripting',
    title: settingsLabel('scripting'),
    data: { settings: 'scripting' },
    canActivate: [settingsGuard],
    loadComponent: () => import('./admin-scripting/admin-scripting').then((m) => m.AdminScripting),
  },
  { path: '**', redirectTo: 'users' },
];
