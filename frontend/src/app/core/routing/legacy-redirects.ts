// SPDX-License-Identifier: AGPL-3.0-only
import { Route, Routes } from '@angular/router';
import { settingsUrl } from '../settings/settings-sections';
import { keepQuery } from './keep-query';

const to = (path: string, target: string): Route => ({
  path,
  pathMatch: 'full',
  redirectTo: keepQuery(target),
});

/**
 * Former addresses of the profile, account, teams and administration pages, kept for bookmarks,
 * mail footers and the SSO account-linking return (`/account/identities?linked=..`, whose query
 * must survive). Each goes to its page in one hop.
 */
export const LEGACY_REDIRECTS: Routes = [
  to('profile/preferences', settingsUrl('display')),
  to('profile/emails', settingsUrl('notifications')),
  to('profile/identities', settingsUrl('security')),
  to('profile/tokens', settingsUrl('tokens')),
  to('profile/forges', settingsUrl('forges')),
  to('profile/teams', settingsUrl('teams')),
  to('profile/teams/:teamId', `${settingsUrl('teams')}/:teamId`),
  to('profile/admin', settingsUrl('users')),
  to('profile/admin/:page', '/settings/admin/:page'),
  to('admin', settingsUrl('users')),
  to('admin/:page', '/settings/admin/:page'),
  to('notifications', settingsUrl('notifications')),
  to('account', '/profile'),
  to('account/tokens', settingsUrl('tokens')),
  to('account/identities', settingsUrl('security')),
  to('account/notifications', settingsUrl('notifications')),
];
