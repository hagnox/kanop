// SPDX-License-Identifier: AGPL-3.0-only
import { Page, addDays, app, expect, openAs, test, today, uniq } from './fixtures';

const crumbs = (page: Page) => page.getByTestId('kn-page-breadcrumbs').getByRole('link');

async function headerBox(page: Page): Promise<{ x: number; y: number }> {
  const box = (await page.getByTestId('kn-page-header').boundingBox())!;
  return { x: Math.round(box.x), y: Math.round(box.y) };
}

test.describe('page header', () => {
  test('shows the breadcrumb, the title and the actions at the same place on every page', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);

    await expect(crumbs(page)).toHaveText(['Projects', project.name, 'Backlog']);
    await expect(page.getByTestId('kn-project-backlog-title')).toHaveText('Backlog');
    const header = page.getByTestId('kn-page-header');
    await expect(header.getByTestId('kn-project-backlog-create-story-button')).toBeVisible();
    const backlogHeader = await headerBox(page);

    await page.goto(app(`/projects/${project.id}/members`));
    await expect(page.getByTestId('kn-project-members-title')).toHaveText('Members');
    await expect(crumbs(page)).toHaveText(['Projects', project.name, 'Members']);
    expect(await headerBox(page)).toEqual(backlogHeader);

    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await page.goto(app(`/projects/${project.id}/board?sprint=${sprint.id}`));
    await expect(crumbs(page)).toHaveText(['Projects', project.name, 'Task board']);
    await expect(
      page.getByTestId('kn-project-board-title').getByTestId('kn-project-board-sprint-button'),
    ).toBeVisible();

    await crumbs(page).nth(1).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
    await crumbs(page).first().click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByTestId('kn-page-breadcrumbs')).toHaveCount(0);
  });

  test('names each project page the same in the sidebar, the breadcrumb and the tab title', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);
    for (const [entry, name] of [
      ['planning', 'Releases'],
      ['backlog', 'Backlog'],
      ['features', 'Features'],
      ['board', 'Task board'],
      ['docs', 'Docs'],
      ['members', 'Members'],
      ['settings', 'Project settings'],
    ]) {
      const link = page.getByTestId(`kn-project-${entry}-tab`);
      await expect(link).toHaveText(name);
      await link.click();
      await expect(crumbs(page)).toHaveText(['Projects', project.name, name]);
      await expect(page).toHaveTitle(new RegExp(`(^|· )${name} · ${project.pkey} · Kanop$`));
    }
  });

  test('a crumb too long ends with an ellipsis and names itself in a hint, the middle ones fold into a menu', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({
      name: uniq('A project name far too long to fit in the breadcrumb of any page'),
    });
    const doc = await api.post<{ id: number }>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Guide'),
      body: 'Text',
    });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);
    await expect(crumbs(page)).toHaveText(['Projects', project.name, 'Docs']);
    const tops = await crumbs(page).evaluateAll((links) =>
      links.map((link) => Math.round(link.getBoundingClientRect().top)),
    );
    expect(new Set(tops).size).toBe(1);

    const projectCrumb = crumbs(page).nth(1);
    await expect(projectCrumb).toHaveCSS('text-overflow', 'ellipsis');
    expect(await projectCrumb.evaluate((link) => link.scrollWidth > link.clientWidth)).toBe(true);
    await projectCrumb.hover();
    await expect(page.locator('tui-hint')).toHaveText(project.name);
    await page.mouse.move(0, 0);
    await expect(page.locator('tui-hint')).toHaveCount(0);
    await crumbs(page).first().focus();
    await page.keyboard.press('Tab');
    await expect(projectCrumb).toBeFocused();
    await expect(page.locator('tui-hint')).toHaveText(project.name);

    await page.setViewportSize({ width: 375, height: 700 });
    const trail = page.getByTestId('kn-page-breadcrumbs');
    const more = trail.getByRole('button', { name: 'Other levels' });
    await expect(more).toBeVisible();
    // The trail folds again on each frame the narrower layout still moves, and every fold
    // recreates the button: a menu opened before it settles is detached under load.
    await trail.evaluate(
      (nav) =>
        new Promise<void>((resolve) => {
          let last = '';
          let still = 0;
          const frame = () => {
            const now = `${nav.innerHTML}|${nav.getBoundingClientRect().width}`;
            still = now === last ? still + 1 : 0;
            last = now;
            if (still >= 5) {
              resolve();
            } else {
              requestAnimationFrame(frame);
            }
          };
          requestAnimationFrame(frame);
        }),
    );
    await expect(trail.getByRole('link', { name: 'Docs' })).toBeVisible();
    const docs = trail.getByRole('link', { name: 'Docs' });
    expect(await docs.evaluate((link) => link.scrollWidth <= link.clientWidth)).toBe(true);
    const docsBox = (await docs.boundingBox())!;
    const trailBox = (await trail.boundingBox())!;
    expect(docsBox.x + docsBox.width).toBeLessThanOrEqual(trailBox.x + trailBox.width);
    await more.click();
    await page.getByRole('menu').getByRole('menuitem', { name: project.name }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
  });

  test('the planning links to the task board under the name of the board page', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const reader = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, reader.user.id, ['STAKEHOLDER']);
    const release = await owner.api.createRelease(project.id);
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await openAs(page, reader.api, `/projects/${project.id}/planning`);

    const button = page.getByTestId(`kn-sprint-${sprint.id}-task-board-button`);
    await expect(button).toHaveText('Task board');
    await expect(button).toHaveAttribute(
      'href',
      new RegExp(`/projects/${project.pkey}/board\\?sprint=${sprint.ref}$`),
    );
    const opened = page.context().waitForEvent('page');
    await button.click({ button: 'middle' });
    const tab = await opened;
    await expect(tab).toHaveURL(
      new RegExp(`/projects/${project.pkey}/board\\?sprint=${sprint.ref}$`),
    );
    await tab.close();

    await button.click();
    await expect(page).toHaveTitle(new RegExp(`(^|· )Task board · ${project.pkey} · Kanop$`));
    await expect(crumbs(page)).toHaveText(['Projects', project.name, 'Task board']);
    await expect(page.getByTestId('kn-project-board-tab')).toHaveText('Task board');
  });

  test('starts the settings, profile and administration headers where project headers start', async ({
    page,
    newUser,
    adminApi,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);
    await expect(page.getByTestId('kn-project-backlog-title')).toHaveText('Backlog');
    const projectHeader = await headerBox(page);
    const top = (await page.getByTestId('kn-shell-header').boundingBox())!;
    expect(projectHeader.y - (top.y + top.height)).toBe(24);

    await page.goto(app(`/projects/${project.id}/settings/general`));
    await expect(page.getByTestId('kn-project-settings-title')).toHaveText('General');
    expect(await headerBox(page)).toEqual(projectHeader);

    // The profile has no sidebar: its header starts where the project list's does.
    await page.goto(app('/projects'));
    await expect(page.getByTestId('kn-page-header')).toBeVisible();
    const listHeader = await headerBox(page);
    await page.goto(app('/profile'));
    await expect(page.getByTestId('kn-profile-info-page')).toBeVisible();
    expect(await headerBox(page)).toEqual(listHeader);

    await openAs(page, adminApi, '/settings/admin');
    await expect(page.getByTestId('kn-admin-nav-users')).toBeVisible();
    expect(await headerBox(page)).toEqual(projectHeader);
  });

  test('filters the backlog by search and by creator avatar', async ({ page, newUser }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['PRODUCT_OWNER']);
    const mine = await owner.api.createStory(project.id, { name: uniq('login') });
    const theirs = await other.api.createStory(project.id, { name: uniq('logout') });
    await owner.api.createStory(project.id, { name: uniq('docs') });

    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    const story = (uid: number) => page.getByTestId(`kn-story-row-${uid}`);
    await expect(story(mine.uid)).toBeVisible();
    await expect(story(theirs.uid)).toBeVisible();

    await page.getByTestId('kn-project-backlog-search-input').fill('log');
    await expect(page.getByTestId('kn-project-backlog-total')).toContainText('Stories: 2');
    await page.getByTestId(`kn-project-backlog-member-filter-${other.user.id}`).click();
    await expect(story(theirs.uid)).toBeVisible();
    await expect(story(mine.uid)).toHaveCount(0);
    await expect(
      page.getByTestId(`kn-project-backlog-member-filter-${other.user.id}`),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('kn-project-backlog-clear-filters-button').click();
    await expect(page.getByTestId('kn-project-backlog-search-input')).toHaveValue('');
    await expect(story(mine.uid)).toBeVisible();
    await expect(
      page.getByTestId(`kn-project-backlog-member-filter-${other.user.id}`),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  test('filters the task board by search and by responsible avatar', async ({ page, newUser }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const release = await owner.api.createRelease(project.id);
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await owner.api.readyStory(project.id);
    await owner.api.planStory(project.id, story.id, sprint.id);
    await owner.api.activateSprint(project.id, sprint.id);
    const mine = await owner.api.createStoryTask(project.id, story.id, { name: uniq('Login') });
    const theirs = await owner.api.createStoryTask(project.id, story.id, { name: uniq('Logout') });
    const free = await owner.api.createStoryTask(project.id, story.id, { name: uniq('Docs') });
    await owner.api.takeTask(project.id, mine.id);
    await other.api.takeTask(project.id, theirs.id);

    await openAs(page, owner.api, `/projects/${project.id}/board`);
    const card = (uid: number) => page.getByTestId(`kn-task-card-${uid}`);
    await expect(card(free.uid)).toBeVisible();

    await page.getByTestId('kn-project-board-search-input').fill('log');
    await expect(card(free.uid)).toHaveCount(0);
    await expect(card(mine.uid)).toBeVisible();
    await page.getByTestId(`kn-project-board-member-filter-${other.user.id}`).click();
    await expect(card(theirs.uid)).toBeVisible();
    await expect(card(mine.uid)).toHaveCount(0);

    await page.getByTestId('kn-project-board-search-input').fill(`#${free.uid}`);
    await expect(card(theirs.uid)).toHaveCount(0);
    await page.getByTestId(`kn-project-board-member-filter-${other.user.id}`).click();
    await expect(card(free.uid)).toBeVisible();
  });

  test('puts people who left the project after the members, under former members', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const release = await owner.api.createRelease(project.id);
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await owner.api.readyStory(project.id);
    await owner.api.planStory(project.id, story.id, sprint.id);
    await owner.api.activateSprint(project.id, sprint.id);
    const mine = await owner.api.createStoryTask(project.id, story.id, { name: uniq('Login') });
    const theirs = await owner.api.createStoryTask(project.id, story.id, { name: uniq('Logout') });
    await owner.api.takeTask(project.id, mine.id);
    await other.api.takeTask(project.id, theirs.id);
    await owner.api.delete(`/api/v1/projects/${project.id}/members/${other.user.id}`);

    await openAs(page, owner.api, `/projects/${project.id}/board`);
    const card = (uid: number) => page.getByTestId(`kn-task-card-${uid}`);
    await expect(card(theirs.uid)).toBeVisible();
    await expect(page.getByTestId(`kn-project-board-member-filter-${owner.user.id}`)).toBeVisible();
    await expect(page.getByTestId(`kn-project-board-member-filter-${other.user.id}`)).toHaveCount(
      0,
    );
    await page.getByTestId('kn-project-board-member-filter-more').click();
    const former = page.getByTestId('kn-project-board-member-filter-former');
    await expect(former).toHaveAttribute('aria-label', 'Former members');
    await former.getByTestId(`kn-project-board-member-filter-${other.user.id}`).click();
    await page.keyboard.press('Escape');
    await expect(card(theirs.uid)).toBeVisible();
    await expect(card(mine.uid)).toHaveCount(0);
  });

  test('filters the Kanban by story creator, former members under their own group', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject({ type: 'KANBAN' });
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const mine = await owner.api.createStory(project.id);
    const theirs = await other.api.createStory(project.id);
    await owner.api.acceptStory(project.id, mine.id);
    await owner.api.acceptStory(project.id, theirs.id);
    await owner.api.delete(`/api/v1/projects/${project.id}/members/${other.user.id}`);

    await openAs(page, owner.api, `/projects/${project.id}/kanban`);
    const card = (uid: number) => page.getByTestId(`kn-kanban-story-${uid}`);
    await expect(card(theirs.uid)).toBeVisible();
    const more = page.getByTestId('kn-project-kanban-member-filter-more');
    await expect(more).toHaveAttribute('aria-label', '+1 · Former members (1)');
    await more.click();
    const former = page.getByTestId('kn-project-kanban-member-filter-former');
    await former.getByTestId(`kn-project-kanban-member-filter-${other.user.id}`).click();
    await page.keyboard.press('Escape');
    await expect(card(theirs.uid)).toBeVisible();
    await expect(card(mine.uid)).toHaveCount(0);
    await expect(page.getByTestId('kn-kanban-column-TODO-count')).toHaveText('2');

    await page.getByTestId(`kn-project-kanban-member-filter-${owner.user.id}`).click();
    await expect(card(mine.uid)).toBeVisible();
  });

  test('keeps the actions on the title line, wrapping below it when there are many', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await page.setViewportSize({ width: 600, height: 900 });
    await openAs(page, api, `/projects/${project.id}/backlog`);
    await expect(page.getByTestId('kn-project-backlog-create-story-button')).toBeVisible();
    // No page has this many actions yet: copies of New story stand in for them.
    const layout = await page.getByTestId('kn-page-header').evaluate(async (head) => {
      const actions = head.querySelector('.actions')!;
      const button = actions.querySelector('button')!;
      for (let i = 0; i < 4; i++) {
        actions.append(button.cloneNode(true));
      }
      await new Promise(requestAnimationFrame);
      const box = (el: Element) => el.getBoundingClientRect();
      return {
        trailBottom: box(head.querySelector('.trail')!).bottom,
        heading: box(head.querySelector('.heading')!),
        title: box(head.querySelector('h1')!),
        actions: box(actions),
        first: box(button),
        rootFont: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
    const middle = (box: { top: number; height: number }) => box.top + box.height / 2;
    expect(layout.actions.height).toBeGreaterThan(layout.first.height * 2);
    expect(Math.abs(middle(layout.first) - middle(layout.heading))).toBeLessThan(2);
    expect(layout.actions.top).toBeGreaterThanOrEqual(layout.trailBottom);
    expect(layout.actions.left - layout.title.left).toBeGreaterThanOrEqual(12 * layout.rootFont);
  });
});
