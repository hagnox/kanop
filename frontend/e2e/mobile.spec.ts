// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page, addDays, app, expect, instanceKey, openAs, test, today } from './fixtures';

const PHONE = { width: 375, height: 800 };

/** The page scrolls sideways when the document is wider than the window. */
async function sideScroll(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** Every control of the top bar sits inside the window, on the bar's single row. */
async function expectBarOnOneLine(page: Page): Promise<void> {
  const bar = (await page.getByTestId('kn-shell-header').boundingBox())!;
  const width = page.viewportSize()!.width;
  const boxes = await page
    .getByTestId('kn-shell-header')
    .locator(':scope > *:visible')
    .evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      }),
    );
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
    expect(box.top).toBeGreaterThanOrEqual(bar.y);
    expect(box.bottom).toBeLessThanOrEqual(bar.y + bar.height);
  }
  const sorted = [...boxes].sort((a, b) => a.left - b.left);
  for (let i = 1; i < sorted.length; i++) {
    expect(sorted[i].left).toBeGreaterThanOrEqual(sorted[i - 1].right - 0.5);
  }
}

/** Waits until the element stops moving, e.g. once a sliding panel or a tab bar has settled. */
async function waitUntilStill(page: Page, target: Locator): Promise<void> {
  await expect
    .poll(async () => {
      const first = (await target.boundingBox())!;
      await page.waitForTimeout(100);
      const second = (await target.boundingBox())!;
      return first.x === second.x && first.y === second.y && first.width === second.width;
    })
    .toBe(true);
}

test.describe('on a phone (375 px)', () => {
  test.use({ viewport: PHONE });

  test('no main page scrolls sideways and the top bar keeps one line', async ({
    page,
    newUser,
  }) => {
    test.setTimeout(120_000);
    const { api } = await newUser();
    const project = await api.createProject({
      name: 'A project name long enough to fold the trail',
    });
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await api.readyStory(project.id, { name: 'A story name that has to wrap twice' });
    await api.planStory(project.id, story.id, sprint.id);
    await api.createStoryTask(project.id, story.id);
    await api.activateSprint(project.id, sprint.id);
    await api.createSprintTask(project.id, sprint.id, 'URGENT');
    const kanban = await api.createProject({ type: 'KANBAN' });

    await openAs(page, api, '/projects');
    for (const [path, ready] of [
      ['/projects', 'kn-projects-page'],
      [`/projects/${project.id}/backlog`, 'kn-project-backlog-title'],
      [`/projects/${project.id}/planning`, `kn-sprint-${sprint.id}`],
      [`/projects/${project.id}/board`, 'kn-project-board-title'],
      [`/projects/${project.id}/features`, 'kn-page-header'],
      [`/projects/${project.id}/docs`, 'kn-page-header'],
      [`/projects/${project.id}/settings`, 'kn-page-header'],
      [`/projects/${kanban.id}/kanban`, 'kn-page-header'],
      ['/settings', 'kn-page-header'],
      ['/profile', 'kn-page-header'],
    ]) {
      await page.goto(app(path));
      await expect(page.getByTestId(ready).first()).toBeVisible();
      await expect.poll(() => sideScroll(page), { message: path }).toBe(0);
      await expectBarOnOneLine(page);
    }
  });

  test('the navigation drawer holds the projects, teams and spaces of the top bar', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects');
    await expect(page.getByTestId('kn-project-switcher-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-shell-spaces-link')).toHaveCount(0);
    await page.getByTestId('kn-shell-sidebar-button').click();
    const drawer = page.getByTestId('kn-shell-sidebar-drawer');
    await expect(drawer.getByTestId('kn-app-nav-projects')).toHaveAttribute('aria-current', 'page');
    await drawer.getByTestId('kn-app-nav-spaces').click();
    await expect(page).toHaveURL(/\/spaces$/);
    await expect(drawer).toHaveCount(0);
  });

  test('the planning shows the sprint column, and the backlog on demand', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await api.readyStory(project.id);
    await openAs(page, api, `/projects/${project.id}/planning`);

    const column = page.getByTestId(`kn-sprint-${sprint.id}`);
    await expect(column).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('kn-project-planning-backlog')).toHaveCount(0);
    await page.getByTestId('kn-project-planning-view-backlog').click();
    await expect(page.getByTestId('kn-project-planning-backlog')).toBeInViewport();
    await expect(column).toBeHidden();
    expect(await sideScroll(page)).toBe(0);
  });

  test('backlog and sprint cards take the full width, one per line', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const planned = await api.readyStory(project.id);
    await api.planStory(project.id, planned.id, sprint.id);
    const waiting = await api.readyStory(project.id);

    // A note of the chosen size was about 180 px wide, half of what a phone has room for.
    const expectFullWidth = async (note: string) => {
      await expect(page.getByTestId(note)).toBeVisible();
      const box = (await page.getByTestId(note).boundingBox())!;
      expect(box.width, note).toBeGreaterThan(PHONE.width - 100);
    };
    await openAs(page, api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-project-backlog-view-backlog').click();
    await expectFullWidth(`kn-story-row-${waiting.uid}`);
    await page.goto(app(`/projects/${project.id}/planning`));
    await expectFullWidth(`kn-plan-story-${planned.uid}`);
  });

  test('the More tab of the story details stays in the panel in French and moves with the arrows', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const story = await api.createStory(project.id);
    await page.addInitScript((key) => localStorage.setItem(key, 'fr'), instanceKey('kn-lang'));
    const tabs = page.getByTestId('kn-story-detail-tabs');
    const more = tabs.getByRole('button', { name: 'Plus' });

    for (const tab of ['details', 'tasks', 'history', 'docs']) {
      await openAs(page, api, `/projects/${project.id}/backlog?story=${story.id}&tab=${tab}`);
      await expect(more).toBeVisible();
      const bar = (await tabs.boundingBox())!;
      const button = (await more.boundingBox())!;
      expect(button.x + button.width, tab).toBeLessThanOrEqual(bar.x + bar.width);
    }

    await openAs(page, api, `/projects/${project.id}/backlog?story=${story.id}`);
    await waitUntilStill(page, more);
    await more.focus();
    await page.keyboard.press('Enter');
    const entries = page.locator('tui-dropdown [data-testid^="kn-story-detail-tab-"]');
    await entries.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(entries.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(entries.last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(entries.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const second = await entries.nth(1).getAttribute('data-testid');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`tab=${second!.replace('kn-story-detail-tab-', '')}`));
  });

  test('the Effort | Sprint row keeps its height when the estimate is cleared', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    await api.estimateStory(project.id, story.id, 5);
    await openAs(page, api, `/projects/${project.id}/backlog?story=${story.id}`);

    const row = page.getByTestId('kn-story-detail-fields');
    await expect(page.getByTestId('kn-story-detail-clear-estimate-button')).toBeVisible();
    const before = (await row.boundingBox())!.height;
    await page.getByTestId('kn-story-detail-clear-estimate-button').click();
    await expect(page.getByTestId('kn-story-detail-sprint-hint-icon')).toBeVisible();
    expect(Math.abs((await row.boundingBox())!.height - before)).toBeLessThan(1);
  });

  test('the tag list opens above the field when there is little room below', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await api.createTags(project.id, ['alpha', 'beta', 'gamma', 'delta', 'epsilon']);
    const story = await api.createStory(project.id);
    await openAs(page, api, `/projects/${project.id}/backlog?story=${story.id}`);

    const field = page.getByTestId('kn-story-detail-tags-input');
    const options = page.getByTestId('kn-story-detail-tags-input-options');
    const openWithRoomBelow = async (room: number) => {
      await waitUntilStill(page, field);
      const box = (await field.boundingBox())!;
      await page.setViewportSize({
        width: PHONE.width,
        height: Math.ceil(box.y + box.height + room),
      });
      await field.click();
      await expect(options.getByRole('option', { name: 'alpha' })).toBeVisible();
      return { list: (await options.boundingBox())!, field: (await field.boundingBox())! };
    };

    const bottom = await openWithRoomBelow(100);
    expect(bottom.list.y + bottom.list.height).toBeLessThan(
      bottom.field.y + bottom.field.height / 2,
    );
    await page.keyboard.press('Escape');
    await expect(options).toBeHidden();

    const top = await openWithRoomBelow(400);
    expect(top.list.y).toBeGreaterThan(top.field.y + top.field.height / 2);
  });

  test('the backlog header keeps its "…" on the line of New story', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    for (let index = 0; index < 12; index++) {
      const story = await api.createStory(project.id);
      await api.acceptStory(project.id, story.id);
      await api.estimateStory(project.id, story.id, 13);
    }
    await openAs(page, api, `/projects/${project.id}/backlog?view=all`);
    await expect(page.getByTestId('kn-project-backlog-total')).toContainText('156');

    const create = (await page
      .getByTestId('kn-project-backlog-create-story-button')
      .boundingBox())!;
    const more = (await page.getByTestId('kn-page-menu-button').boundingBox())!;
    expect(Math.abs(more.y + more.height / 2 - (create.y + create.height / 2))).toBeLessThan(2);
    expect(more.x).toBeGreaterThan(create.x);
    expect(await sideScroll(page)).toBe(0);
  });

  test('the board bar keeps the chart and print buttons beside the filters', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await api.activateSprint(project.id, sprint.id);
    await openAs(page, api, `/projects/${project.id}/board`);

    const filters = (await page.getByTestId('kn-project-board-filters').boundingBox())!;
    const chart = (await page.getByTestId('kn-report-board-button').boundingBox())!;
    expect(chart.y).toBeLessThan(filters.y + filters.height);
    expect(chart.x).toBeGreaterThanOrEqual(filters.x + filters.width);
  });

  test('the breadcrumb "…" opens a menu inside the screen', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject({
      name: 'A project name long enough to fold into the breadcrumb menu',
    });
    await openAs(page, api, `/projects/${project.id}/backlog`);

    const more = page.getByTestId('kn-page-crumbs-more');
    await expect(more).toHaveAttribute('aria-haspopup', 'menu');
    await more.click();
    const menu = page.getByTestId('kn-page-crumbs-menu');
    await expect(menu).toBeInViewport({ ratio: 1 });
    await expect(page.locator('tui-dropdown[role="menu"]')).toHaveCount(1);
    const box = (await menu.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width - 8);
    await expect(page.getByRole('menu').getByRole('menuitem')).toHaveCount(1);
    const entry = menu.getByTestId('kn-page-crumb-project-menu');
    await expect(entry).toHaveText(project.name);
    await entry.click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
  });

  test('the sprint menu lights one row at a time and shows Delete as destructive', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await openAs(page, api, `/projects/${project.id}/planning`);

    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    const remove = page.getByTestId(`kn-sprint-${sprint.id}-delete`);
    const edit = page.getByTestId(`kn-sprint-${sprint.id}-edit`);
    const color = (selector: typeof remove) =>
      selector.evaluate((option) => getComputedStyle(option).color);
    expect(await color(remove)).not.toBe(await color(edit));

    // The pointer rests on Delete while the arrow keys walk the focus up to Edit (the first press
    // may only move the focus from the button into the list).
    await remove.hover();
    await expect(async () => {
      await page.keyboard.press('ArrowUp');
      await expect(edit).toBeFocused({ timeout: 250 });
    }).toPass();
    await expect(remove).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const lit = await page
      .locator('tui-dropdown [tuiOption]')
      .evaluateAll(
        (options) =>
          options.filter(
            (option) => getComputedStyle(option).backgroundColor !== 'rgba(0, 0, 0, 0)',
          ).length,
      );
    expect(lit).toBe(1);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`the avatar menu shows the keyboard focus (${scheme})`, async ({ page, newUser }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const { api } = await newUser();
      await openAs(page, api, '/projects');
      const body = expect(page.locator('body'));
      await (scheme === 'dark' ? body : body.not).toHaveAttribute('tuitheme', 'dark');

      await page.getByTestId('kn-shell-user-menu-button').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('kn-shell-my-tasks-button')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      const profile = page.getByTestId('kn-shell-profile-button');
      await expect(profile).toBeFocused();
      expect(await profile.evaluate((option) => getComputedStyle(option).boxShadow)).toMatch(
        /inset/,
      );
    });
  }
});

test('at 768 px the projects and teams menus of the top bar do not overlap', async ({
  page,
  newUser,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  const { api } = await newUser();
  const project = await api.createProject();
  await openAs(page, api, `/projects/${project.id}/backlog`);
  await expect(page.getByTestId('kn-project-backlog-title')).toBeVisible();
  await expectBarOnOneLine(page);
  expect(await sideScroll(page)).toBe(0);
});
