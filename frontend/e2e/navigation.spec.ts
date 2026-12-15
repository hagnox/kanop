// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { dialog, expect, instanceKey, openAs, test, uniq } from './fixtures';

const sidebar = (page: Page) => page.getByTestId('kn-project-sidebar');
const entryIds = (page: Page) =>
  sidebar(page)
    .locator('a.entry')
    .evaluateAll((entries) =>
      entries.map((entry) => entry.getAttribute('data-testid')!.replace(/^kn-project-|-tab$/g, '')),
    );

test.describe('Shell navigation', () => {
  test('the top bar offers Projects, Teams, Create, search, notifications and the user menu', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const team = await api.createTeam(uniq('team'));
    const project = await api.createProject({ teamId: team.id });
    await openAs(page, api, `/projects/${project.id}/backlog`);

    const header = page.getByTestId('kn-shell-header');
    await expect(header).toHaveCSS('height', '56px');
    for (const testId of [
      'kn-shell-logo',
      'kn-project-switcher-button',
      'kn-team-switcher-button',
      'kn-shell-create-button',
      'kn-global-search-input',
      'kn-shell-notifications-button',
      'kn-shell-user-menu-button',
    ]) {
      await expect(header.getByTestId(testId)).toBeVisible();
    }

    await header.getByTestId('kn-team-switcher-button').click();
    await page.getByTestId(`kn-team-switcher-option-${team.id}`).click();
    await expect(page).toHaveURL(new RegExp(`/teams/${team.id}$`));
    await expect(page.getByTestId('kn-account-sidebar')).toBeVisible();
    await expect(page.getByTestId('kn-settings-nav-teams')).toHaveAttribute('aria-current', 'page');
    await expect(sidebar(page)).toHaveCount(0);

    // The teams addresses open the pages directly.
    await page.goto('teams');
    await expect(page).toHaveURL(/\/teams$/);
    await page.goto(`teams/${team.id}`);
    await expect(page).toHaveURL(new RegExp(`/teams/${team.id}$`));

    await page.goto(`projects/${project.id}/backlog`);
    await header.getByTestId('kn-shell-create-button').click();
    await page.getByTestId('kn-shell-create-story').click();
    await expect(dialog(page)).toBeVisible();
    const name = uniq('top-bar-story');
    await page.getByTestId('kn-story-create-name-input').fill(name);
    await page.getByTestId('kn-story-create-submit-button').click();
    await expect(dialog(page)).toHaveCount(0);
    // The backlog on screen shows it without a reload: the live feed leaves out one's own changes.
    await expect(page.getByRole('main').getByText(name)).toBeVisible();
  });

  test('the project sidebar lists the planning and development windows and marks the current one', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);

    await expect(page.getByTestId('kn-project-name')).toHaveText(project.name);
    await expect(page.getByTestId('kn-project-sidebar-planning')).toBeVisible();
    await expect(page.getByTestId('kn-project-sidebar-development')).toBeVisible();
    expect(await entryIds(page)).toEqual([
      'planning',
      'backlog',
      'features',
      'board',
      'reports',
      'code',
      'docs',
      'apps',
      'members',
      'settings',
    ]);
    await expect(page.getByTestId('kn-project-backlog-tab')).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.getByTestId('kn-project-apps-tab').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/apps$`));
    await expect(sidebar(page).locator('[aria-current="page"]')).toHaveCount(1);
    await expect(page.getByTestId('kn-project-apps-tab')).toHaveAttribute('aria-current', 'page');

    await page.getByTestId('kn-project-settings-tab').click();
    await expect(page.getByTestId('kn-project-settings-general-tab')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(sidebar(page).locator('[aria-current="page"]')).toHaveCount(1);
  });

  test('the sidebar folds to an icon rail with its button and [, and stays folded after a reload', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);

    const aside = sidebar(page);
    await expect(aside).toHaveCSS('width', '240px');
    await page.getByTestId('kn-project-sidebar-toggle').click();
    await expect(aside).toHaveCSS('width', '56px');
    await expect(page.getByTestId('kn-project-sidebar-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await page.getByTestId('kn-project-features-tab').hover();
    await expect(page.locator('tui-hint')).toHaveText('Features');

    await page.reload();
    await expect(sidebar(page)).toHaveCSS('width', '56px');
    expect(
      await page.evaluate(
        (key) => localStorage.getItem(key),
        instanceKey(`kn-sidebar-collapsed-${user.id}`),
      ),
    ).toBe('true');

    await page.getByTestId('kn-project-backlog-search-input').focus();
    await page.keyboard.press('[');
    await expect(sidebar(page)).toHaveCSS('width', '56px');
    await page.getByTestId('kn-project-backlog-search-input').blur();
    await page.keyboard.press('[');
    await expect(sidebar(page)).toHaveCSS('width', '240px');
  });

  test('the sidebar stays under the top bar while a long doc page scrolls, open and folded', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const columns = Array.from({ length: 24 }, (_, i) => `Column ${i}`);
    const table = `| ${columns.join(' | ')} |\n|${' --- |'.repeat(24)}\n| ${columns.join(' | ')} |`;
    const body = Array.from({ length: 60 }, (_, i) =>
      [
        `## Section ${i + 1}`,
        `Paragraph ${i + 1} ${'x'.repeat(i % 4 === 0 ? 300 : 20)} of a long page.`,
        i % 10 === 0 ? table : '',
        i % 15 === 0 ? '```\n' + 'y'.repeat(400) + '\n```' : '',
      ].join('\n\n'),
    ).join('\n\n');
    const doc = await api.post<{ id: number }>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('page'),
      body,
    });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}#section-30`);
    await expect(page.getByText('Paragraph 60', { exact: false })).toBeVisible();

    const headerBottom = await page
      .getByTestId('kn-shell-header')
      .evaluate((header) => header.getBoundingClientRect().bottom);
    const expectInPlace = async () => {
      await expect
        .poll(() =>
          sidebar(page).evaluate((aside) => Math.round(aside.getBoundingClientRect().top)),
        )
        .toBe(Math.round(headerBottom));
      const box = await sidebar(page).evaluate((aside) => {
        const rect = aside.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 8);
        return { bottom: rect.bottom, onTop: !!hit && aside.contains(hit) };
      });
      expect(Math.round(box.bottom)).toBe(page.viewportSize()!.height);
      expect(box.onTop, 'nothing covers the sidebar').toBe(true);
    };

    for (const width of ['240px', '56px']) {
      await expect(sidebar(page)).toHaveCSS('width', width);
      await page.mouse.move(800, 400);
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(0, 600);
      }
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(2000);
      await expectInPlace();
      await page.keyboard.press('End');
      await expectInPlace();
      await page.mouse.wheel(0, -1500);
      await expectInPlace();
      await page.getByTestId('kn-project-sidebar-toggle').click();
    }
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'nothing scrolls the page sideways').toBe(page.viewportSize()!.width);
  });

  test('the sidebar entries scroll inside it on a short window, not the page', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await page.setViewportSize({ width: 1280, height: 420 });
    await openAs(page, api, `/projects/${project.id}/backlog`);

    const nav = sidebar(page).locator('.t-nav-scrollbar');
    const scrollable = await nav.evaluate((box) => box.scrollHeight - box.clientHeight);
    expect(scrollable, 'the entries are taller than the sidebar').toBeGreaterThan(0);
    const scrollY = await page.evaluate(() => window.scrollY);
    await nav.hover();
    await page.mouse.wheel(0, 2000);
    await expect.poll(() => nav.evaluate((box) => box.scrollTop)).toBeGreaterThan(scrollable / 2);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await expect(page.getByTestId('kn-project-sidebar-toggle')).toBeInViewport();
  });

  for (const width of [1280, 1920]) {
    test(`at ${width}×800 the scroll box reaches the footer and the current settings page stays clear of the fade`, async ({
      page,
      newUser,
    }) => {
      const { api } = await newUser();
      const project = await api.createProject();
      await page.setViewportSize({ width, height: 800 });
      await openAs(page, api, `/projects/${project.id}/settings/general`);

      const nav = sidebar(page).locator('.t-nav-scrollbar');
      await expect(page.getByTestId('kn-project-settings-general-tab')).toBeInViewport();
      const box = (await nav.boundingBox())!;
      const footer = (await sidebar(page).locator('footer').boundingBox())!;
      expect(
        Math.abs(box.y + box.height - footer.y),
        'the scrolling box reaches the footer',
      ).toBeLessThanOrEqual(1);
      expect(await sidebar(page).locator('footer a.entry').count()).toBe(0);

      const fade = await nav.evaluate((el) => parseFloat(getComputedStyle(el).fontSize) * 1.5);
      const tops = await nav
        .locator('a.entry')
        .evaluateAll((entries) => entries.map((entry) => entry.getBoundingClientRect().top));
      const middle = tops.filter(
        (top) => top > box.y + fade && top + 40 < box.y + box.height - fade,
      );
      expect(middle.length, 'entries away from the edges are shown whole').toBeGreaterThan(5);

      await nav.hover();
      await page.mouse.wheel(0, 2000);
      await expect(sidebar(page).getByTestId('kn-project-members-tab')).toBeInViewport();

      // A settings page low in the list is scrolled clear of the bottom fade, not onto it.
      await page.goto(page.url().replace('/settings/general', '/settings/tags'));
      const tags = sidebar(page).getByTestId('kn-project-settings-tags-tab');
      await expect(tags).toBeInViewport();
      await expect
        .poll(async () => {
          const row = (await tags.boundingBox())!;
          const shown = (await nav.boundingBox())!;
          return shown.y + shown.height - (row.y + row.height);
        })
        .toBeGreaterThanOrEqual(fade);
    });
  }

  test('on a tall window Members and the settings sit at the bottom of the sidebar', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await page.setViewportSize({ width: 1920, height: 1200 });
    await openAs(page, api, `/projects/${project.id}/backlog`);

    const settings = (await sidebar(page).getByTestId('kn-project-settings-tab').boundingBox())!;
    const footer = (await sidebar(page).locator('footer').boundingBox())!;
    expect(footer.y - (settings.y + settings.height)).toBeLessThan(16);
    const apps = (await sidebar(page).getByTestId('kn-project-apps-tab').boundingBox())!;
    const members = (await sidebar(page).getByTestId('kn-project-members-tab').boundingBox())!;
    expect(members.y - (apps.y + apps.height)).toBeGreaterThan(100);
  });

  test('at 768 px the sidebar opens folded even when it was left open on a wide screen', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);
    await page.evaluate(
      (key) => localStorage.setItem(key, 'false'),
      instanceKey(`kn-sidebar-collapsed-${user.id}`),
    );
    await page.setViewportSize({ width: 768, height: 800 });
    await page.reload();
    await expect(sidebar(page)).toHaveCSS('width', '56px');

    await page.getByTestId('kn-project-sidebar-toggle').click();
    await expect(sidebar(page)).toHaveCSS('width', '240px');
    expect(
      await page.evaluate(
        (key) => localStorage.getItem(key),
        instanceKey(`kn-sidebar-collapsed-${user.id}`),
      ),
    ).toBe('false');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(sidebar(page)).toHaveCSS('width', '240px');
  });

  test('a skip link is the first stop of the keyboard and moves it to the page', async ({
    page,
    newUser,
    browserName,
  }) => {
    // Safari moves Tab between fields only, not links, unless the user turns that on.
    test.skip(browserName === 'webkit', 'links are not Tab stops in Safari by default');
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);
    await expect(page.getByTestId('kn-project-backlog-search-input')).toBeVisible();
    const url = page.url();

    const skip = page.getByTestId('kn-shell-skip-link');
    await expect(skip).not.toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await expect(skip).toHaveText('Skip to content');
    await page.keyboard.press('Enter');
    await expect(page.locator('#kn-main')).toBeFocused();
    expect(page.url()).toBe(url);
    await page.keyboard.press('Tab');
    const inMain = await page.evaluate(() => !!document.activeElement?.closest('#kn-main'));
    expect(inMain, 'the next stop is in the page').toBe(true);
  });

  test('below 768 px the sidebar is a drawer over the page, opened from the menu button', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await page.setViewportSize({ width: 600, height: 800 });
    await openAs(page, api, `/projects/${project.id}/backlog`);

    await expect(sidebar(page)).toHaveCount(0);
    const menu = page.getByTestId('kn-shell-sidebar-button');
    await menu.click();
    const drawer = page.getByTestId('kn-shell-sidebar-drawer');
    await expect(drawer).toBeVisible();
    await drawer.getByTestId('kn-project-planning-tab').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/planning$`));
    await expect(drawer).toHaveCount(0);
    await expect(menu).toBeFocused();

    await menu.click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(menu).toBeFocused();

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(600);
  });

  test('the settings, teams and administration share one sidebar; the Instance group is for administrators only', async ({
    page,
    newUser,
    adminApi,
  }) => {
    const account = (p: Page) => p.getByTestId('kn-account-sidebar');
    const { api } = await newUser();
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAs(page, api, '/settings/tokens');
    await expect(account(page)).toBeVisible();
    await expect(page.getByTestId('kn-project-sidebar')).toHaveCount(0);
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await expect(page.getByTestId('kn-settings-nav-tokens')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('kn-account-sidebar-personal')).toBeVisible();
    await expect(page.getByTestId('kn-account-sidebar-teams')).toBeVisible();
    await expect(account(page).locator('[data-testid^="kn-admin-nav-"]')).toHaveCount(0);
    await expect(page.getByTestId('kn-account-sidebar-instance')).toHaveCount(0);

    await page.keyboard.press('[');
    await expect(account(page)).toHaveCSS('width', '56px');
    await page.reload();
    await expect(account(page)).toHaveCSS('width', '56px');
    await page.getByTestId('kn-account-sidebar-toggle').click();
    await expect(account(page)).toHaveCSS('width', '240px');

    await page.getByTestId('kn-settings-nav-teams').click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByTestId('kn-settings-nav-teams')).toHaveAttribute('aria-current', 'page');

    await page.goto('projects');
    await expect(page.getByTestId('kn-projects-page')).toBeVisible();
    await expect(account(page)).toHaveCount(0);

    await openAs(page, adminApi, '/settings/admin/audit');
    await expect(page.getByTestId('kn-admin-nav-audit')).toHaveAttribute('aria-current', 'page');
    await expect(account(page).locator('[aria-current="page"]')).toHaveCount(1);
    await page.getByTestId('kn-admin-nav-branding').click();
    await expect(page).toHaveURL(/\/settings\/admin\/branding$/);
    await expect(page.getByTestId('kn-admin-nav-branding')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('kn-account-sidebar-instance')).toBeVisible();
    await page.getByTestId('kn-settings-nav-display').click();
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-profile-preferences-page')).toBeVisible();
  });

  test('below 768 px the settings sidebar is a drawer too', async ({ page, newUser }) => {
    const { api } = await newUser();
    await page.setViewportSize({ width: 600, height: 800 });
    await openAs(page, api, '/settings/display');
    await expect(page.getByTestId('kn-account-sidebar')).toHaveCount(0);
    await page.getByTestId('kn-shell-sidebar-button').click();
    const drawer = page.getByTestId('kn-shell-sidebar-drawer');
    await drawer.getByTestId('kn-settings-nav-tokens').click();
    await expect(page).toHaveURL(/\/settings\/tokens$/);
    await expect(drawer).toHaveCount(0);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(600);
  });
});
