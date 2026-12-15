// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { app, chooseUserMenuEntry, expect, openAs, test } from './fixtures';

const sidebar = (page: Page) => page.getByTestId('kn-account-sidebar');
const groups = (page: Page) =>
  sidebar(page)
    .locator('h2.section')
    .evaluateAll((titles) => titles.map((title) => title.getAttribute('data-testid')));

test.describe('Profile and settings', () => {
  test('the user menu offers My tasks, Profile, Settings and Sign out; Settings opens the hub', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects');
    await page.getByTestId('kn-shell-user-menu-button').click();
    const options = page.locator('tui-data-list [tuiOption]');
    await expect(options).toHaveCount(4);
    await expect(options.nth(0)).toHaveAttribute('data-testid', 'kn-shell-my-tasks-button');
    await expect(options.nth(1)).toHaveAttribute('data-testid', 'kn-shell-profile-button');
    await expect(options.nth(2)).toHaveAttribute('data-testid', 'kn-shell-settings-button');
    await expect(options.nth(3)).toHaveAttribute('data-testid', 'kn-shell-logout-button');
    await expect(page.locator('tui-data-list hr')).toHaveCount(1);

    await page.getByTestId('kn-shell-settings-button').click();
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-settings-nav-display')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('kn-page-crumb-settings')).toHaveText('Settings');
    await expect(page.getByTestId('kn-page-crumb-settings-personal')).toHaveText('My account');

    // The profile is who I am: no settings sidebar, no password.
    await chooseUserMenuEntry(page, 'profile');
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByTestId('kn-profile-info-form')).toBeVisible();
    await expect(sidebar(page)).toHaveCount(0);
    await expect(page.getByTestId('kn-profile-password-form')).toHaveCount(0);
  });

  test('a user who manages nothing sees the personal pages and the teams only', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/settings');
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-settings-nav-teams')).toBeVisible();
    expect(await groups(page)).toEqual(['kn-account-sidebar-personal', 'kn-account-sidebar-teams']);
    await expect(page.getByTestId('kn-settings-nav-projects')).toHaveCount(0);
    await expect(page.locator('[data-testid^="kn-admin-nav-"]')).toHaveCount(0);

    await page.goto(app('/settings/security'));
    await expect(page.getByTestId('kn-profile-password-form')).toBeVisible();
    await expect(page.getByTestId('kn-linked-accounts-page')).toBeVisible();

    for (const path of ['/settings/admin/users', '/settings/admin/audit']) {
      await page.goto(app(path));
      await expect(page).toHaveURL(/\/settings\/display$/);
    }
    // Typed by hand, Projects I manage opens and says there is nothing to manage.
    await page.goto(app('/settings/projects'));
    await expect(page.getByTestId('kn-managed-projects-empty')).toBeVisible();
  });

  test('a Product Owner or Scrum Master finds the project settings through Projects I manage', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, '/settings/display');
    await page.getByTestId('kn-settings-nav-projects').click();
    await expect(page).toHaveURL(/\/settings\/projects$/);
    expect(await groups(page)).toEqual([
      'kn-account-sidebar-personal',
      'kn-account-sidebar-teams',
      'kn-account-sidebar-projects',
    ]);
    await expect(page.getByTestId(`kn-managed-projects-row-${project.id}`)).toBeVisible();
    await page.getByTestId(`kn-managed-projects-settings-link-${project.id}`).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/general$`));
    await expect(page.getByTestId('kn-project-settings-title')).toBeVisible();
    await expect(page.getByTestId('kn-project-sidebar')).toBeVisible();
  });

  test('an administrator finds the administration in the Instance group', async ({
    page,
    adminApi,
  }) => {
    await openAs(page, adminApi, '/settings');
    await expect(page.getByTestId('kn-account-sidebar-instance')).toBeVisible();
    for (const page_ of ['users', 'branding', 'audit', 'provisioning']) {
      await expect(page.getByTestId(`kn-admin-nav-${page_}`)).toHaveAttribute(
        'href',
        new RegExp(`/settings/admin/${page_}$`),
      );
    }
    await page.getByTestId('kn-admin-nav-audit').click();
    await expect(page).toHaveURL(/\/settings\/admin\/audit$/);
    await expect(page.getByTestId('kn-page-crumb-settings-instance')).toHaveText('Instance');

    await page.goto(app('/profile'));
    await expect(page.locator('[data-testid^="kn-admin-nav-"]')).toHaveCount(0);
  });

  test('the former addresses open the new pages and keep their query', async ({
    page,
    adminApi,
  }) => {
    await openAs(page, adminApi, '/projects');
    const cases: [string, RegExp][] = [
      ['/profile/admin/users?q=e2e', /\/settings\/admin\/users\?q=e2e$/],
      ['/profile/preferences', /\/settings\/display$/],
      ['/profile/emails?from=mail', /\/settings\/notifications\?from=mail$/],
      ['/admin', /\/settings\/admin\/users$/],
      ['/notifications', /\/settings\/notifications$/],
      ['/account/identities?x=1', /\/settings\/security\?x=1$/],
      ['/profile/teams', /\/teams$/],
    ];
    for (const [from, to] of cases) {
      const navigations: string[] = [];
      const record = (frame: { url(): string }) => {
        if (frame.url() !== 'about:blank') {
          navigations.push(frame.url());
        }
      };
      page.on('framenavigated', record);
      await page.goto(app(from));
      await expect(page).toHaveURL(to);
      page.off('framenavigated', record);
      // One hop: from the former address straight to the new page, through no other address.
      const path = (url: string) => new URL(url).pathname + new URL(url).search;
      expect(navigations.filter((url) => !to.test(url) && !path(url).endsWith(from))).toEqual([]);
    }
  });

  test('below 768 px the settings drawer keeps its group titles', async ({ page, adminApi }) => {
    await page.setViewportSize({ width: 600, height: 800 });
    await openAs(page, adminApi, '/settings/display');
    await page.getByTestId('kn-shell-sidebar-button').click();
    const drawer = page.getByTestId('kn-shell-sidebar-drawer');
    await expect(drawer.getByTestId('kn-account-sidebar-personal')).toBeVisible();
    await expect(drawer.getByTestId('kn-account-sidebar-instance')).toBeVisible();
    await drawer.getByTestId('kn-admin-nav-users').click();
    await expect(page).toHaveURL(/\/settings\/admin\/users$/);
    await expect(drawer).toHaveCount(0);
  });
});
