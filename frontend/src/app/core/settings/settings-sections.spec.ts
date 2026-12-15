// SPDX-License-Identifier: AGPL-3.0-only
import {
  SETTINGS_SCOPES,
  SETTINGS_SECTIONS,
  SettingsSection,
  isSettingsUrl,
  settingsCrumbs,
  settingsEntryOf,
  settingsUrl,
} from './settings-sections';

describe('settings sections', () => {
  it.each([
    ['/settings/display', 'display'],
    ['/settings/security?linked=github', 'security'],
    ['/teams', 'teams'],
    ['/teams/4', 'teams'],
    ['/settings/projects', 'projects'],
    ['/settings/admin/users', 'users'],
    ['/settings/admin/branding#logo', 'branding'],
    ['/settings', null],
    ['/settings/unknown', null],
    ['/settingsx', null],
    ['/profile', null],
    ['/projects/3/settings/team', null],
  ])('%s -> %s', (url, entry) => {
    expect(settingsEntryOf(url)).toBe(entry);
  });

  it('takes the settings and teams pages as the settings area, not the profile', () => {
    expect(isSettingsUrl('/settings')).toBe(true);
    expect(isSettingsUrl('/settings/admin/users?q=a')).toBe(true);
    expect(isSettingsUrl('/teams/4')).toBe(true);
    expect(isSettingsUrl('/profile')).toBe(false);
    expect(isSettingsUrl('/projects/3/settings')).toBe(false);
    expect(isSettingsUrl('/teamsx')).toBe(false);
  });

  it('keeps each scope in one block, in scope order, with unique ids and urls', () => {
    const scopes = SETTINGS_SECTIONS.map((section) => section.scope);
    expect([...new Set(scopes)]).toEqual(SETTINGS_SCOPES);
    expect(new Set(SETTINGS_SECTIONS.map((section) => section.id)).size).toBe(scopes.length);
    expect(new Set(SETTINGS_SECTIONS.map((section) => section.url)).size).toBe(scopes.length);
  });

  it('gives the instance pages to administrators only, the scripts to scripting', () => {
    const instance: readonly SettingsSection[] = SETTINGS_SECTIONS.filter((section) => section.scope === 'instance');
    expect(instance.every((section) => section.right !== 'user')).toBe(true);
    expect(SETTINGS_SECTIONS.find((section) => section.id === 'scripting')?.right).toBe(
      'scripting',
    );
    expect(settingsUrl('audit')).toBe('/settings/admin/audit');
    expect(settingsUrl('tokens')).toBe('/settings/tokens');
  });

  it('puts Settings and the group over a page, the group leading to its first page', () => {
    expect(settingsCrumbs('audit')).toEqual([
      { key: 'settings.title', link: '/settings', testId: 'kn-page-crumb-settings' },
      {
        key: 'settings.groups.instance',
        link: '/settings/admin/access',
        testId: 'kn-page-crumb-settings-instance',
      },
    ]);
    expect(settingsCrumbs('tokens')[1].link).toBe('/settings/display');
  });
});
