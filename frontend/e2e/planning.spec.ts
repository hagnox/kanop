// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  Locator,
  Page,
  TestProject,
  TestRelease,
  TestSprint,
  addDays,
  dialog,
  expectReadableListRow,
  expect,
  notification,
  openAs,
  pickOption,
  projectKey,
  test,
  uniq,
} from './fixtures';

const planningUrl = (project: TestProject) => `/projects/${project.id}/planning`;
const planStory = (page: Page, uid: number) => page.getByTestId(`kn-plan-story-${uid}`);
const sprintList = (page: Page, sprint: TestSprint) =>
  page.getByTestId(`kn-sprint-${sprint.id}-stories-list`);
const backlogList = (page: Page) => page.getByTestId('kn-project-planning-backlog-list');
const releaseRow = (page: Page, release: TestRelease) =>
  page.getByTestId(`kn-release-${release.id}`);
const sprintColumn = (page: Page, sprint: TestSprint) => page.getByTestId(`kn-sprint-${sprint.id}`);
const isInert = (column: Locator) => column.evaluate((el) => el.closest('[inert]') !== null);

const typeDate = (iso: string) => {
  const [year, month, day] = iso.split('-');
  return `${month}/${day}/${year}`;
};

async function fillDate(page: Page, testId: string, iso: string) {
  const input = page.getByTestId(testId);
  await input.fill(typeDate(iso));
  await input.blur();
}

/**
 * Sprint columns are paged by width (the columns out of the page are inert): page towards the
 * sprint until its column is shown.
 */
async function showSprint(page: Page, sprint: TestSprint) {
  const label = page.getByTestId('kn-project-planning-pager-label');
  const column = sprintColumn(page, sprint);
  const inPage = async () => (await column.count()) > 0 && !(await isInert(column));
  while (!(await inPage())) {
    const text = (await label.textContent()) ?? '';
    const from = Number(/(\d+)-/.exec(text)?.[1]);
    const direction = sprint.index < from ? 'previous' : 'next';
    await page.getByTestId(`kn-project-planning-pager-${direction}`).click();
    await expect(label).not.toHaveText(text);
  }
  await expect(sprintColumn(page, sprint)).toBeVisible();
}

async function confirm(page: Page, name: string) {
  await dialog(page).getByRole('button', { name, exact: true }).click();
}

/** Starts a drag on `handle` and leaves the mouse button down. */
async function grab(page: Page, handle: Locator) {
  const from = (await handle.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 5 });
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
}

async function moveOver(page: Page, target: Locator, position: 'center' | 'top' = 'center') {
  const to = (await target.boundingBox())!;
  await page.mouse.move(
    to.x + Math.min(40, to.width / 2),
    position === 'top' ? to.y + 2 : to.y + to.height / 2,
    { steps: 25 },
  );
}

async function dragTo(
  page: Page,
  handle: Locator,
  target: Locator,
  position: 'center' | 'top' = 'center',
) {
  await grab(page, handle);
  await moveOver(page, target, position);
  await page.mouse.up();
}

/** Index of the slot among the notes of `list` while a card is dragged over it. */
const slotIndex = (list: Locator) =>
  list.evaluate((el) =>
    Array.from(el.children).findIndex((child) => child.classList.contains('cdk-drag-placeholder')),
  );

/**
 * Sprint B holds three stories (two notes per row: two, then one), sprint A the story to move.
 * Returns the centres of B's notes in rank order, a height just above the lists (outside every
 * list) and the horizontal centre of the moved note.
 */
async function threeStorySprint(page: Page, api: Api) {
  const { project, sprints } = await setup(api);
  const [from, to] = sprints;
  const moved = await api.readyStory(project.id, { effort: 1 });
  await api.planStory(project.id, moved.id, from.id);
  const kept = [];
  for (let i = 0; i < 3; i++) {
    const story = await api.readyStory(project.id, { effort: 1 });
    await api.planStory(project.id, story.id, to.id);
    kept.push(story);
  }
  await page.setViewportSize({ width: 1520, height: 800 });
  await openAs(page, api, planningUrl(project));
  const list = sprintList(page, to);
  const order = (await api.listSprintStories(project.id, to.id)).map((s) => s.id);
  const notes = await Promise.all(
    order.map(async (id) => {
      const story = kept.find((k) => k.id === id)!;
      const box = (await list.getByTestId(`kn-plan-story-${story.uid}`).boundingBox())!;
      return { id, x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y };
    }),
  );
  const above = notes[0].top - 12;
  const grabbed = (await page.getByTestId(`kn-plan-story-${moved.uid}`).boundingBox())!;
  return { project, to, moved, list, order, notes, above, start: grabbed.x + grabbed.width / 2 };
}

/** Moves the pointer through `points`, a few steps each. */
async function path(page: Page, points: [number, number][]) {
  for (const [x, y] of points) {
    await page.mouse.move(x, y, { steps: 8 });
  }
}

/** Whether `column` lies entirely inside the visible part of the sprint strip. */
async function inView(page: Page, column: Locator) {
  const view = (await page.getByTestId('kn-project-planning-board').boundingBox())!;
  const box = await column.boundingBox();
  return !!box && box.x >= view.x - 1 && box.x + box.width <= view.x + view.width + 1;
}

async function setup(api: Api, options: { sprints?: boolean; pkey?: string } = {}) {
  const project = await api.createProject({ pkey: options.pkey });
  const release = await api.createRelease(project.id);
  const sprints =
    options.sprints === false ? [] : await api.generateSprints(project.id, release.id);
  return { project, release, sprints };
}

test.describe('releases', () => {
  test('shows a single empty state and creates the first release in progress', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, planningUrl(project));

    await expect(page.getByTestId('kn-release-list-empty')).toBeVisible();
    await expect(page.getByTestId('kn-project-planning-no-release')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-planning-board')).toHaveCount(0);

    const name = uniq('rel');
    await page.getByTestId('kn-project-planning-create-release-button').click();
    await page.getByTestId('kn-release-dialog-name-input').fill(name);
    await page.getByTestId('kn-release-dialog-submit-button').click();

    await expect.poll(async () => (await owner.api.listReleases(project.id)).length).toBe(1);
    const [release] = await owner.api.listReleases(project.id);
    await expect(page.getByTestId(`kn-release-${release.id}-name`)).toHaveText(name);
    await expect(page.getByTestId(`kn-release-${release.id}-state`)).toHaveText('In progress');
    await expect(page.getByTestId('kn-project-planning-release-name')).toHaveText(name);
    await expect(page.getByTestId('kn-release-list-empty')).toHaveCount(0);
  });

  test('date errors are translated', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await owner.api.createRelease(project.id, { startDate: addDays(0), endDate: addDays(59) });
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId('kn-page-menu-button').click();
    await page.getByTestId('kn-project-planning-create-release-button').click();
    await page.getByTestId('kn-release-dialog-name-input').fill(uniq('rel'));
    await fillDate(page, 'kn-release-dialog-start-input', addDays(70));
    await fillDate(page, 'kn-release-dialog-end-input', addDays(65));
    await page.getByTestId('kn-release-dialog-submit-button').click();
    await expect(page.getByTestId('kn-release-dialog-end-error')).toHaveText(
      'The end date must be after the start date.',
    );

    await fillDate(page, 'kn-release-dialog-start-input', addDays(30));
    await fillDate(page, 'kn-release-dialog-end-input', addDays(120));
    await page.getByTestId('kn-release-dialog-submit-button').click();
    await expect(page.getByTestId('kn-release-dialog-end-error')).toHaveText(
      'The release overlaps the previous one.',
    );
    await expect(dialog(page)).toBeVisible();
  });

  test('edit and delete go through the row menu with a named confirmation', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await owner.api.createRelease(project.id, { startDate: addDays(0), endDate: addDays(59) });
    const second = await owner.api.createRelease(project.id, {
      startDate: addDays(60),
      endDate: addDays(119),
    });
    await openAs(page, owner.api, planningUrl(project));
    await expect(releaseRow(page, second)).toBeVisible();

    const renamed = uniq('renamed');
    await page.getByTestId(`kn-release-${second.id}-menu`).click();
    await page.getByTestId(`kn-release-${second.id}-edit`).click();
    await page.getByTestId('kn-release-dialog-name-input').fill(renamed);
    await page.getByTestId('kn-release-dialog-submit-button').click();
    await expect(page.getByTestId(`kn-release-${second.id}-name`)).toHaveText(renamed);

    await page.getByTestId(`kn-release-${second.id}-menu`).click();
    await page.getByTestId(`kn-release-${second.id}-delete`).click();
    await expect(dialog(page)).toContainText('Delete this release?');
    await expect(dialog(page)).toContainText(`“${renamed}”`);
    await confirm(page, 'Delete release');
    await expect(releaseRow(page, second)).toHaveCount(0);
    expect(await owner.api.listReleases(project.id)).toHaveLength(1);
  });

  test('a team member sees the plan read only', async ({ page, newUser }) => {
    const owner = await newUser();
    const member = await newUser();
    const { project, release, sprints } = await setup(owner.api);
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    await openAs(page, member.api, planningUrl(project));

    await expect(page.getByTestId('kn-project-planning-readonly-notice')).toBeVisible();
    await expect(page.getByTestId(`kn-release-${release.id}-name`)).toBeVisible();
    await expect(page.getByTestId('kn-project-planning-create-release-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-planning-create-sprint-button')).toHaveCount(0);
    await expect(page.getByTestId(`kn-sprint-${sprints[0].id}-activate`)).toHaveCount(0);
  });

  test('closing is hidden while sprints are open', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release, sprints } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));
    await expect(releaseRow(page, release)).toBeVisible();
    await expect(page.getByTestId(`kn-release-${release.id}-close`)).toHaveCount(0);

    for (const sprint of sprints) {
      await owner.api.activateSprint(project.id, sprint.id);
      await owner.api.closeSprint(project.id, sprint.id);
    }
    await page.reload();
    await page.getByTestId(`kn-release-${release.id}-close`).click();
    await confirm(page, 'Close release');
    await expect(page.getByTestId(`kn-release-${release.id}-state`)).toHaveText('Done');
  });

  test('a release that is not selected offers closing only once its sprints are done', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const current = await owner.api.createRelease(project.id, { endDate: addDays(29) });
    const next = await owner.api.createRelease(project.id, {
      startDate: addDays(30),
      endDate: addDays(59),
    });
    const sprint = await owner.api.createSprint(project.id, current.id, {
      startDate: addDays(0),
      endDate: addDays(13),
    });
    await owner.api.activateSprint(project.id, sprint.id);
    await openAs(page, owner.api, planningUrl(project));
    await page.getByTestId(`kn-release-${next.id}-select`).click();
    await expect(page.getByTestId('kn-project-planning-release-name')).toHaveText(next.name);
    await expect(page.getByTestId(`kn-release-${current.id}-close`)).toHaveCount(0);

    await owner.api.closeSprint(project.id, sprint.id);
    await page.reload();
    await page.getByTestId(`kn-release-${next.id}-select`).click();
    await expect(page.getByTestId('kn-project-planning-release-name')).toHaveText(next.name);
    await page.getByTestId(`kn-release-${current.id}-close`).click();
    await confirm(page, 'Close release');
    await expect(page.getByTestId(`kn-release-${current.id}-state`)).toHaveText('Done');
  });

  test('a feature is linked to a release from the feature dialog', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    await openAs(page, owner.api, `/projects/${project.id}/features`);
    await page.getByTestId('kn-project-features-create-button').click();
    await page.getByTestId('kn-feature-dialog-name-input').fill(uniq('feat'));
    await pickOption(page, 'kn-feature-dialog-release-select', release.name);
    await page.getByTestId('kn-feature-dialog-submit-button').click();
    await expect(page.getByTestId('kn-feature-list').getByRole('listitem')).toHaveCount(1);

    const [saved] = await owner.api.get<{ featureIds: number[] }[]>(
      `/api/v1/projects/${project.id}/releases`,
    );
    expect(saved.featureIds).toHaveLength(1);
  });

  test('an archived project shows a read only planning notice', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api);
    await owner.api.post(`/api/v1/projects/${project.id}/archive`);
    await openAs(page, owner.api, planningUrl(project));

    await expect(page.getByTestId('kn-project-planning-archived-notice')).toBeVisible();
    await expect(page.getByTestId(`kn-release-${release.id}-name`)).toBeVisible();
    await expect(page.getByTestId('kn-project-planning-create-release-button')).toHaveCount(0);
  });
});

test.describe('sprints', () => {
  test('creates, generates, edits and deletes sprints', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api, { sprints: false });
    await openAs(page, owner.api, planningUrl(project));
    await expect(page.getByTestId('kn-project-planning-sprints-empty')).toBeVisible();

    const goal = uniq('goal');
    await page.getByTestId('kn-project-planning-create-sprint-button').click();
    await page.getByTestId('kn-sprint-dialog-goal-input').fill(goal);
    await page.getByTestId('kn-sprint-dialog-submit-button').click();
    await expect(page.getByTestId('kn-project-planning-sprints-empty')).toHaveCount(0);
    const [first] = await owner.api.listSprints(project.id, release.id);
    await expect(page.getByTestId(`kn-sprint-${first.id}-goal`)).toHaveText(goal);

    await page.getByTestId('kn-page-menu-button').click();
    await page.getByTestId('kn-project-planning-generate-sprints-button').click();
    await expect(page.getByTestId('kn-sprint-generate-duration-input')).toHaveValue('14');
    await page.getByTestId('kn-sprint-generate-submit-button').click();
    await expect
      .poll(async () => (await owner.api.listSprints(project.id, release.id)).length)
      .toBeGreaterThan(2);
    const sprints = await owner.api.listSprints(project.id, release.id);
    for (const sprint of sprints.slice(1)) {
      const days = (Date.parse(sprint.endDate) - Date.parse(sprint.startDate)) / 86_400_000 + 1;
      expect(days).toBe(14);
    }
    await showSprint(page, sprints.at(-1)!);

    const renamed = uniq('goal-edited');
    await showSprint(page, first);
    await page.getByTestId(`kn-sprint-${first.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${first.id}-edit`).click();
    await page.getByTestId('kn-sprint-dialog-goal-input').fill(renamed);
    await page.getByTestId('kn-sprint-dialog-submit-button').click();
    await expect(page.getByTestId(`kn-sprint-${first.id}-goal`)).toHaveText(renamed);

    const last = sprints.at(-1)!;
    await showSprint(page, last);
    await page.getByTestId(`kn-sprint-${last.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${last.id}-delete`).click();
    await expect(dialog(page)).toContainText(`Delete Sprint ${last.index}?`);
    await confirm(page, 'Delete sprint');
    await expect(sprintColumn(page, last)).toHaveCount(0);
    expect(await owner.api.listSprints(project.id, release.id)).toHaveLength(sprints.length - 1);
  });

  test('the board pages the sprint columns at 768px instead of scrolling', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    for (const sprint of sprints) {
      const story = await owner.api.readyStory(project.id, { effort: 1 });
      await owner.api.planStory(project.id, story.id, sprint.id);
    }
    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, owner.api, planningUrl(project));
    await expect(page.getByTestId('kn-project-planning-board')).toBeVisible();

    await expect(page.getByTestId('kn-project-planning-pager')).toBeVisible();
    await expect(page.getByTestId('kn-project-planning-pager-previous')).toBeDisabled();
    await page.getByTestId('kn-project-planning-pager-next').click();
    await expect(page.getByTestId('kn-project-planning-pager-previous')).toBeEnabled();
    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(pageOverflow).toBeLessThanOrEqual(0);
  });
});

test('the planning has one vertical scroll in a short and in a tall window', async ({
  page,
  newUser,
}) => {
  const owner = await newUser();
  const { project, sprints } = await setup(owner.api);
  for (let i = 0; i < 14; i++) {
    const story = await owner.api.readyStory(project.id, { effort: 1 });
    if (i % 2 === 0) {
      await owner.api.planStory(project.id, story.id, sprints[0].id);
    }
  }
  // Elements that scroll vertically now (the page counts when its document overflows).
  const scrolling = () =>
    page.evaluate(() => {
      const root = document.scrollingElement!;
      const inner = [...document.querySelectorAll<HTMLElement>('body *')].filter((element) => {
        const overflow = getComputedStyle(element).overflowY;
        return (
          (overflow === 'auto' || overflow === 'scroll') &&
          element.scrollHeight > element.clientHeight + 1
        );
      });
      return inner.length + (root.scrollHeight > root.clientHeight + 1 ? 1 : 0);
    });

  await page.setViewportSize({ width: 1280, height: 800 });
  await openAs(page, owner.api, planningUrl(project));
  await expect(backlogList(page).locator('.kn-note-item').first()).toBeVisible();
  await expect.poll(scrolling).toBe(1);
  // Short window: the columns grow with their notes, the page scrolls.
  const backlog = await backlogList(page).boundingBox();
  const notes = await backlogList(page).locator('.kn-note-item').count();
  expect(notes).toBeGreaterThan(4);
  expect(backlog!.height).toBeGreaterThan(800 / 2);

  // Tall window: the page fits it, the columns scroll their own notes.
  await page.setViewportSize({ width: 1280, height: 1100 });
  await expect
    .poll(() =>
      page.evaluate(
        () => document.scrollingElement!.scrollHeight - document.scrollingElement!.clientHeight,
      ),
    )
    .toBeLessThanOrEqual(1);
});

for (const width of [1280, 1920, 3440]) {
  test(`the planning notes fill the row, two in the backlog, of every size at ${width}px`, async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    for (let i = 0; i < 20; i++) {
      const story = await owner.api.readyStory(project.id, { effort: 1 });
      if (i < 8) {
        await owner.api.planStory(project.id, story.id, sprints[0].id);
      }
    }
    await page.setViewportSize({ width, height: 1000 });
    await openAs(page, owner.api, planningUrl(project));
    const notes = backlogList(page).locator('.kn-note-item');
    await expect(notes).toHaveCount(12);

    for (const mode of ['small', 'grid', 'list'] as const) {
      await page.getByTestId(`kn-project-planning-mode-${mode}`).click();
      await expect(backlogList(page)).toHaveClass(new RegExp(`kn-note-grid-${mode}`));
      const list = (await backlogList(page).boundingBox())!;
      const first = (await notes.nth(0).boundingBox())!;
      const second = (await notes.nth(1).boundingBox())!;
      if (mode === 'list') {
        expect(first.width).toBeGreaterThan(list.width - 24);
      } else {
        // At least two notes side by side, and no band wider than the note gap after the row.
        expect(second.y).toBe(first.y);
        const rowEnd = await notes.evaluateAll((items) => {
          const top = items[0].getBoundingClientRect().y;
          const row = items.filter((item) => item.getBoundingClientRect().y === top);
          return Math.max(...row.map((item) => item.getBoundingClientRect().right));
        });
        expect(list.x + list.width - rowEnd).toBeLessThanOrEqual(16);
      }
      // A sprint column is as wide as its notes (its list lends 7 px of end padding to the scroll
      // bar), and the strip ends with its last visible column: the room left stays empty after it.
      if (mode !== 'list') {
        const lane = (await sprintList(page, sprints[0]).boundingBox())!;
        const boxes = await sprintList(page, sprints[0])
          .locator('.kn-note-item')
          .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
        const firstRow = boxes.filter((box) => box.y === boxes[0].y);
        const end = Math.max(...firstRow.map((box) => box.right));
        expect(lane.x + lane.width - end).toBeLessThanOrEqual(16);
        const strip = (await page.getByTestId('kn-project-planning-board').boundingBox())!;
        const lastShown = await page
          .locator('kn-sprint-column:not([inert])')
          .evaluateAll((columns) =>
            Math.max(...columns.map((column) => column.getBoundingClientRect().right)),
          );
        expect(Math.abs(strip.x + strip.width - lastShown)).toBeLessThanOrEqual(1);
        // The notes stretch from the chosen size, by at most a quarter, to fill the row: the last
        // sprint column ends at the page's right edge. Holds while the cap is not reached, which is
        // the case at these widths with the current note sizes.
        const chosen = mode === 'small' ? 182 : 205;
        expect(first.width).toBeGreaterThanOrEqual(chosen - 0.5);
        expect(first.width).toBeLessThanOrEqual(chosen * 1.25 + 0.5);
        const columns = (await page.locator('.columns').boundingBox())!;
        expect(columns.x + columns.width - lastShown).toBeLessThan(16);
      }
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('the board opens scrolled to the sprint in progress', async ({ page, newUser }) => {
  const owner = await newUser();
  const { project, sprints } = await setup(owner.api);
  const [first, second] = sprints;
  const finished = await owner.api.readyStory(project.id, { effort: 1 });
  const next = await owner.api.readyStory(project.id, { effort: 2 });
  await owner.api.planStory(project.id, finished.id, first.id);
  await owner.api.planStory(project.id, next.id, second.id);
  await owner.api.activateSprint(project.id, first.id);
  await owner.api.doneStory(project.id, finished.id);
  await owner.api.closeSprint(project.id, first.id);
  await owner.api.activateSprint(project.id, second.id);
  await page.setViewportSize({ width: 1520, height: 800 });
  await openAs(page, owner.api, planningUrl(project));
  await expect(sprintList(page, second).getByTestId(`kn-plan-story-${next.uid}`)).toBeVisible();

  const board = page.getByTestId('kn-project-planning-board');
  const view = (await board.boundingBox())!;
  const column = (await sprintColumn(page, second).boundingBox())!;
  expect(column.x).toBeGreaterThanOrEqual(view.x - 1);
  expect(column.x + column.width).toBeLessThanOrEqual(view.x + view.width + 1);
  const columnStarts = await board.evaluate((el) =>
    Array.from(el.querySelector('.board')!.children, (child) => child.getBoundingClientRect().left),
  );
  expect(columnStarts.some((left) => Math.abs(left - view.x) <= 1)).toBe(true);
});

test.describe('story planning', () => {
  // Two sprint columns in view, as at 1280 px before the project sidebar took 240 px of it.
  test.use({ viewport: { width: 1520, height: 720 } });

  test('dragging plans, reorders and unplans stories', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [sprint] = sprints;
    const a = await owner.api.readyStory(project.id, { effort: 3 });
    const b = await owner.api.readyStory(project.id, { effort: 5 });
    await openAs(page, owner.api, planningUrl(project));
    await expect(planStory(page, a.uid)).toBeVisible();

    await dragTo(page, page.getByTestId(`kn-plan-story-${a.uid}-handle`), sprintList(page, sprint));
    await expect(sprintList(page, sprint).getByTestId(`kn-plan-story-${a.uid}`)).toBeVisible();
    await expect(backlogList(page).getByTestId(`kn-plan-story-${a.uid}`)).toHaveCount(0);
    await expect(sprintList(page, sprint).getByTestId(`kn-plan-story-${a.uid}-state`)).toHaveText(
      'Planned',
    );

    await dragTo(page, page.getByTestId(`kn-plan-story-${b.uid}-handle`), sprintList(page, sprint));
    await expect(sprintList(page, sprint).getByTestId(`kn-plan-story-${b.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-capacity`)).toHaveText('Planned 8 pts');
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-progress`)).toHaveCount(0);
    const ids = async () =>
      (await owner.api.listSprintStories(project.id, sprint.id)).map((s) => s.id);
    const planned = await ids();
    expect([...planned].sort()).toEqual([a.id, b.id].sort());
    const [top, bottom] = planned.map((id) => (id === a.id ? a : b));

    await dragTo(
      page,
      page.getByTestId(`kn-plan-story-${bottom.uid}-handle`),
      page.getByTestId(`kn-plan-story-${top.uid}`),
      'top',
    );
    await expect.poll(ids).toEqual([bottom.id, top.id]);

    await dragTo(page, page.getByTestId(`kn-plan-story-${a.uid}-handle`), backlogList(page));
    await expect(backlogList(page).getByTestId(`kn-plan-story-${a.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-capacity`)).toHaveText('Planned 5 pts');
    expect((await owner.api.listStories(project.id, 'BACKLOG')).map((s) => s.id)).toContain(a.id);
  });

  test('dragging moves a planned story to another sprint at the drop rank', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [from, to] = sprints;
    const moved = await owner.api.readyStory(project.id, { effort: 3 });
    const kept = await owner.api.readyStory(project.id, { effort: 5 });
    await owner.api.planStory(project.id, moved.id, from.id);
    await owner.api.planStory(project.id, kept.id, to.id);
    await page.setViewportSize({ width: 1520, height: 800 });
    await openAs(page, owner.api, planningUrl(project));
    await expect(sprintList(page, to).getByTestId(`kn-plan-story-${kept.uid}`)).toBeVisible();

    await dragTo(
      page,
      page.getByTestId(`kn-plan-story-${moved.uid}-handle`),
      sprintList(page, to).getByTestId(`kn-plan-story-${kept.uid}`),
      'top',
    );
    await expect(sprintList(page, to).getByTestId(`kn-plan-story-${moved.uid}`)).toBeVisible();
    await expect(sprintList(page, from).getByTestId(`kn-plan-story-${moved.uid}`)).toHaveCount(0);
    await expect
      .poll(async () => (await owner.api.listSprintStories(project.id, to.id)).map((s) => s.id))
      .toEqual([moved.id, kept.id]);
    expect(await owner.api.listSprintStories(project.id, from.id)).toEqual([]);
  });

  test('a story dropped on the middle note of a sprint takes its place', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, to, moved, list, order, notes, above, start } = await threeStorySprint(
      page,
      owner.api,
    );

    await grab(page, page.getByTestId(`kn-plan-story-${moved.uid}-handle`));
    const [, second] = notes;
    await path(page, [
      [start, above],
      [second.x, above],
      [second.x, second.top + 20],
    ]);
    expect(await slotIndex(list)).toBe(1);
    await page.mouse.up();

    await expect
      .poll(async () => (await owner.api.listSprintStories(project.id, to.id)).map((s) => s.id))
      .toEqual([order[0], moved.id, order[1], order[2]]);
  });

  test('a story pushed past the last note of a sprint lands at its end', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, to, moved, list, order, notes, above, start } = await threeStorySprint(
      page,
      owner.api,
    );

    await grab(page, page.getByTestId(`kn-plan-story-${moved.uid}-handle`));
    const [first, second, third] = notes;
    await path(page, [
      [start, above],
      [first.x, above],
      [first.x, first.y],
      [first.x, third.y],
      [second.x, third.y],
    ]);
    expect(await slotIndex(list)).toBe(3);
    await page.mouse.up();

    await expect
      .poll(async () => (await owner.api.listSprintStories(project.id, to.id)).map((s) => s.id))
      .toEqual([...order, moved.id]);
  });

  test('a done sprint refuses a dragged story', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [done, running] = sprints;
    const finished = await owner.api.readyStory(project.id, { effort: 1 });
    const moved = await owner.api.readyStory(project.id, { effort: 2 });
    await owner.api.planStory(project.id, finished.id, done.id);
    await owner.api.activateSprint(project.id, done.id);
    await owner.api.doneStory(project.id, finished.id);
    await owner.api.closeSprint(project.id, done.id);
    await owner.api.planStory(project.id, moved.id, running.id);
    await page.setViewportSize({ width: 1520, height: 800 });
    await openAs(page, owner.api, planningUrl(project));
    await showSprint(page, done);
    await showSprint(page, running);

    await grab(page, page.getByTestId(`kn-plan-story-${moved.uid}-handle`));
    await moveOver(page, sprintList(page, done));
    await expect(sprintList(page, done)).not.toHaveClass(/cdk-drop-list-receiving/);
    await expect(sprintList(page, done).locator('.cdk-drag-placeholder')).toHaveCount(0);
    await page.mouse.up();

    await expect(notification(page, 'Drop cancelled')).toBeVisible();
    await expect(sprintList(page, running).getByTestId(`kn-plan-story-${moved.uid}`)).toBeVisible();
    expect((await owner.api.listSprintStories(project.id, done.id)).map((s) => s.id)).toEqual([
      finished.id,
    ]);
    expect((await owner.api.listSprintStories(project.id, running.id)).map((s) => s.id)).toEqual([
      moved.id,
    ]);
  });

  test('dragging near the edge scrolls the sprints to an off-screen sprint', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [first, second, third] = sprints;
    const moved = await owner.api.readyStory(project.id, { effort: 3 });
    await owner.api.planStory(project.id, moved.id, first.id);
    await page.setViewportSize({ width: 1520, height: 800 });
    await openAs(page, owner.api, planningUrl(project));
    await expect(sprintList(page, first).getByTestId(`kn-plan-story-${moved.uid}`)).toBeVisible();
    const target = sprintColumn(page, third);
    expect(await inView(page, target)).toBe(false);
    expect(await isInert(target)).toBe(true);

    await grab(page, page.getByTestId(`kn-plan-story-${moved.uid}-handle`));
    await moveOver(page, sprintList(page, second));
    const board = (await page.getByTestId('kn-project-planning-board').boundingBox())!;
    const lane = (await sprintList(page, second).boundingBox())!;
    await page.mouse.move(board.x + board.width - 4, lane.y + 40, { steps: 10 });
    await expect.poll(() => inView(page, target), { timeout: 15_000 }).toBe(true);
    await moveOver(page, sprintList(page, third));
    await page.mouse.up();

    await expect(sprintList(page, third).getByTestId(`kn-plan-story-${moved.uid}`)).toBeVisible();
    await expect
      .poll(async () => (await owner.api.listSprintStories(project.id, third.id)).map((s) => s.id))
      .toEqual([moved.id]);
    await expect.poll(() => isInert(target)).toBe(false);
    const view = (await page.getByTestId('kn-project-planning-board').boundingBox())!;
    const starts = await page
      .getByTestId('kn-project-planning-board')
      .evaluate((el) =>
        Array.from(el.querySelector('.board')!.children, (c) => c.getBoundingClientRect().left),
      );
    expect(starts.some((left) => Math.abs(left - view.x) <= 1)).toBe(true);
  });

  test('a story in progress moves from the running sprint to the next one', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [running, next] = sprints;
    const moved = await owner.api.readyStory(project.id, { effort: 3 });
    await owner.api.planStory(project.id, moved.id, running.id);
    await owner.api.activateSprint(project.id, running.id);
    await page.setViewportSize({ width: 1520, height: 800 });
    await openAs(page, owner.api, planningUrl(project));
    await expect(
      sprintList(page, running).getByTestId(`kn-plan-story-${moved.uid}-state`),
    ).toHaveText('In progress');

    await dragTo(
      page,
      page.getByTestId(`kn-plan-story-${moved.uid}-handle`),
      sprintList(page, next),
    );

    await expect(sprintList(page, next).getByTestId(`kn-plan-story-${moved.uid}-state`)).toHaveText(
      'Planned',
    );
    await expect(sprintList(page, running).getByTestId(`kn-plan-story-${moved.uid}`)).toHaveCount(
      0,
    );
    const planned = await owner.api.listSprintStories(project.id, next.id);
    expect(planned.map((s) => [s.id, s.state])).toEqual([[moved.id, 'PLANNED']]);
  });

  test('the sprint menu plans checked stories through the Plan stories dialog', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [sprint] = sprints;
    const a = await owner.api.readyStory(project.id, { effort: 3 });
    const b = await owner.api.readyStory(project.id, { effort: 5 });
    await openAs(page, owner.api, planningUrl(project));
    await showSprint(page, sprint);

    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${sprint.id}-plan-stories`).click();
    const box = dialog(page).getByTestId(`kn-sprint-plan-story-${a.uid}`);
    await expect(box).toBeEnabled();
    await expect(dialog(page).getByTestId('kn-sprint-plan-all')).toBeEnabled();
    await box.check();
    await expect(box).toBeChecked();
    await expect(dialog(page).getByTestId('kn-sprint-plan-total')).toContainText('3');
    await dialog(page).getByTestId('kn-sprint-plan-submit-button').click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(sprintList(page, sprint).getByTestId(`kn-plan-story-${a.uid}`)).toBeVisible();
    await expect(backlogList(page).getByTestId(`kn-plan-story-${b.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-capacity`)).toHaveText('Planned 3 pts');
    expect((await owner.api.listSprintStories(project.id, sprint.id)).map((s) => s.id)).toEqual([
      a.id,
    ]);
  });

  test('the story drawer returns a planned story to the backlog', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [sprint] = sprints;
    const story = await owner.api.readyStory(project.id, { effort: 2 });
    await owner.api.planStory(project.id, story.id, sprint.id);
    await openAs(page, owner.api, planningUrl(project));
    await expect(sprintList(page, sprint).getByTestId(`kn-plan-story-${story.uid}`)).toBeVisible();

    await page.getByTestId(`kn-plan-story-${story.uid}-open`).click();
    const drawer = page.getByTestId('kn-story-detail');
    await drawer.getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-unplan-button').click();
    await expect(drawer.getByTestId('kn-story-detail-unplan-button')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await expect(backlogList(page).getByTestId(`kn-plan-story-${story.uid}`)).toBeVisible();
    await expect(sprintList(page, sprint).getByTestId(`kn-plan-story-${story.uid}`)).toHaveCount(0);
  });

  test('a dependent story cannot be planned before its dependency', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const base = await owner.api.readyStory(project.id);
    const dependent = await owner.api.readyStory(project.id, { dependsOnId: base.id });
    await openAs(page, owner.api, planningUrl(project));

    await dragTo(
      page,
      page.getByTestId(`kn-plan-story-${dependent.uid}-handle`),
      sprintList(page, sprints[0]),
    );
    await expect(
      notification(
        page,
        `It depends on "${base.name}", which must be planned in the same or an earlier sprint.`,
      ),
    ).toBeVisible();
    await expect(backlogList(page).getByTestId(`kn-plan-story-${dependent.uid}`)).toBeVisible();
  });

  test('a dependency cannot be unplanned while a dependent is planned', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const base = await owner.api.readyStory(project.id);
    const dependent = await owner.api.readyStory(project.id, { dependsOnId: base.id });
    await owner.api.planStory(project.id, base.id, sprints[0].id);
    await owner.api.planStory(project.id, dependent.id, sprints[0].id);
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId(`kn-plan-story-${base.uid}-menu`).click();
    await page.getByTestId(`kn-plan-story-${base.uid}-unplan`).click();
    await expect(
      notification(
        page,
        `"${dependent.name}" depends on this story and is already planned: it cannot end up before it.`,
      ),
    ).toBeVisible();
    await expect(
      sprintList(page, sprints[0]).getByTestId(`kn-plan-story-${base.uid}`),
    ).toBeVisible();
  });

  test('planning and unplanning work from the keyboard', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const story = await owner.api.readyStory(project.id);
    await openAs(page, owner.api, planningUrl(project));

    const menu = page.getByTestId(`kn-plan-story-${story.uid}-menu`);
    await menu.focus();
    await page.keyboard.press('Enter');
    const planOption = page.getByTestId(`kn-plan-story-${story.uid}-plan-${sprints[0].id}`);
    await expect(planOption).toBeVisible();
    await planOption.focus();
    await page.keyboard.press('Enter');
    await expect(
      sprintList(page, sprints[0]).getByTestId(`kn-plan-story-${story.uid}`),
    ).toBeVisible();

    await menu.focus();
    await page.keyboard.press('Enter');
    const unplanOption = page.getByTestId(`kn-plan-story-${story.uid}-unplan`);
    await expect(unplanOption).toBeVisible();
    await unplanOption.focus();
    await page.keyboard.press('Enter');
    await expect(backlogList(page).getByTestId(`kn-plan-story-${story.uid}`)).toBeVisible();
  });
});

test.describe('sprint lifecycle', () => {
  test('activating starts the stories and they can be marked done and undone', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api, { pkey: projectKey().slice(0, 4) });
    const [sprint] = sprints;
    const story = await owner.api.readyStory(project.id, { effort: 3 });
    await owner.api.planStory(project.id, story.id, sprint.id);
    await openAs(page, owner.api, planningUrl(project));
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-key`)).toHaveText(
      `${project.pkey}-${story.uid}`,
    );

    await page.getByTestId(`kn-sprint-${sprint.id}-activate`).click();
    await expect(dialog(page)).toContainText(`Activate Sprint ${sprint.index}?`);
    await confirm(page, 'Activate sprint');
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-state`)).toHaveText('In progress');
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-state`)).toHaveText('In progress');
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-capacity`)).toContainText(
      'Planned 3 / capacity 3 pts',
    );
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-remaining`)).toHaveText('0 h remaining');
    for (const width of [1280, 768]) {
      await page.setViewportSize({ width, height: 800 });
      const name = await page.getByTestId(`kn-plan-story-${story.uid}-name`).boundingBox();
      const main = await page.getByTestId(`kn-plan-story-${story.uid}-open`).boundingBox();
      expect(name?.width ?? 0).toBeGreaterThanOrEqual((main?.width ?? 0) * 0.6);
    }
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-done`)).toHaveCount(0);

    for (const width of [1280, 768]) {
      await page.setViewportSize({ width, height: 800 });
      await page.getByTestId(`kn-plan-story-${story.uid}-menu`).click();
      const item = await page.getByTestId(`kn-plan-story-${story.uid}-done`).boundingBox();
      expect(item?.width ?? 0).toBeGreaterThanOrEqual(150);
      expect(item?.height ?? 0).toBeLessThan(48);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(`kn-plan-story-${story.uid}-done`)).toHaveCount(0);
    }

    await page.getByTestId(`kn-plan-story-${story.uid}-menu`).click();
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-done`)).toHaveText('Mark as Done');
    await page.getByTestId(`kn-plan-story-${story.uid}-done`).click();
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-state`)).toHaveText('Done');
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-stories`)).toContainText(
      '1/1 story done',
    );

    await page.getByTestId(`kn-plan-story-${story.uid}-menu`).click();
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-undone`)).toHaveText(
      'Mark as In progress',
    );
    await page.getByTestId(`kn-plan-story-${story.uid}-undone`).click();
    await expect(page.getByTestId(`kn-plan-story-${story.uid}-state`)).toHaveText('In progress');
    await expect(page.getByTestId(`kn-sprint-${sprint.id}-stories`)).toContainText(
      '0/1 story done',
    );
  });

  test('closing names the next sprint, moves unfinished stories and shows the velocity', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [first, second] = sprints;
    const finished = await owner.api.readyStory(project.id, { effort: 3 });
    const unfinished = await owner.api.readyStory(project.id, { effort: 5 });
    await owner.api.planStory(project.id, finished.id, first.id);
    await owner.api.planStory(project.id, unfinished.id, first.id);
    await owner.api.activateSprint(project.id, first.id);
    await owner.api.doneStory(project.id, finished.id);
    await openAs(page, owner.api, planningUrl(project));

    await expect(page.getByTestId(`kn-sprint-${first.id}-close`)).toHaveAttribute(
      'data-appearance',
      'primary',
    );
    await page.getByTestId(`kn-sprint-${first.id}-close`).click();
    await expect(dialog(page)).toContainText(`Close Sprint ${first.index}?`);
    await expect(dialog(page)).toContainText(
      `Unfinished stories move to the top of Sprint ${second.index}`,
    );
    await confirm(page, 'Close sprint');

    await expect(page.getByTestId(`kn-sprint-${first.id}-state`)).toHaveText('Done');
    await expect(page.getByTestId(`kn-sprint-${first.id}-velocity`)).toContainText('3 pts');
    await expect(
      sprintList(page, first).getByTestId(`kn-plan-story-${finished.uid}`),
    ).toBeVisible();
    await showSprint(page, second);
    await expect(
      sprintList(page, second).getByTestId(`kn-plan-story-${unfinished.uid}`),
    ).toBeVisible();
  });
});

test.describe('sprint and release details', () => {
  test('a sprint opens in the details panel and starts from it', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId(`kn-sprint-${sprints[0].id}-title`).click();
    const panel = page.getByTestId('kn-sprint-detail');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('kn-sprint-detail-heading')).toContainText('Sprint 1');
    await panel.getByTestId('kn-sprint-detail-tab-notes').click();
    await expect(panel.getByTestId('kn-sprint-detail-tab-panel-notes')).toBeVisible();
    await panel.getByTestId('kn-sprint-detail-next-button').click();
    await expect(panel.getByTestId('kn-sprint-detail-heading')).toContainText('Sprint 2');
    await panel.getByTestId('kn-sprint-detail-previous-button').click();

    await panel.getByTestId('kn-sprint-detail-action-activate').click();
    await confirm(page, 'Activate sprint');
    await expect(page.getByTestId(`kn-sprint-${sprints[0].id}-state`)).toHaveText('In progress');
    await expect(panel.getByTestId('kn-sprint-detail-action-close')).toBeVisible();
    await panel.getByTestId('kn-sprint-detail-close-button').click();
    await expect(panel).toHaveCount(0);
  });

  test('a sprint title stays on one line and keeps its number beside a narrow column', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const story = await owner.api.readyStory(project.id, { effort: 2 });
    await owner.api.planStory(project.id, story.id, sprints[0].id);
    // A sprint in progress has the widest shortcut (Close) beside its title.
    await owner.api.activateSprint(project.id, sprints[0].id);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, owner.api, planningUrl(project));
    await page.getByTestId(`kn-plan-story-${story.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail')).toBeVisible();

    // The panel slides in: measure once the columns have their final width.
    await expect(async () => {
      let checked = 0;
      let cut = 0;
      for (const sprint of sprints) {
        const title = page.getByTestId(`kn-sprint-${sprint.id}-title`);
        if (!(await title.isVisible())) {
          continue;
        }
        const { oneLine, numberWhole, wordCut } = await title.evaluate((button, index) => {
          const word = button.querySelector<HTMLElement>('.title-word')!;
          const number = button.querySelector<HTMLElement>('.title-number')!;
          const box = button.getBoundingClientRect();
          const digits = number.getBoundingClientRect();
          return {
            oneLine: box.height < 2 * parseFloat(getComputedStyle(button).fontSize),
            numberWhole: digits.right <= box.right + 0.5 && number.textContent === `${index}`,
            wordCut: word.scrollWidth > word.clientWidth,
          };
        }, sprint.index);
        expect(oneLine, `Sprint ${sprint.index}`).toBe(true);
        expect(numberWhole, `Sprint ${sprint.index}`).toBe(true);
        checked += 1;
        cut += wordCut ? 1 : 0;
      }
      expect(checked).toBeGreaterThan(0);
      expect(cut, 'a column narrow enough to cut the word').toBeGreaterThan(0);
    }).toPass();
  });

  test('the release opens in the details panel from the window bar', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release, sprints } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId('kn-project-planning-release-name').click();
    const panel = page.getByTestId('kn-release-detail');
    await expect(panel.getByTestId('kn-release-detail-heading')).toHaveText(release.name);
    await expect(panel.getByTestId('kn-release-detail-sprints')).toHaveText(String(sprints.length));
    await panel.getByTestId('kn-release-detail-edit-button').click();
    await expect(page.getByTestId('kn-release-dialog-name-input')).toHaveValue(release.name);
  });

  test('the release details close on Escape and give the focus back to the release menu', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));

    const menu = page.getByTestId(`kn-release-${release.id}-menu`);
    await menu.click();
    await page.getByTestId(`kn-release-${release.id}-details`).click();
    const panel = page.getByTestId('kn-release-detail');
    await expect(panel.getByTestId('kn-release-detail-heading')).toHaveText(release.name);
    await expect.poll(() => panel.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    // Escape is left to a menu still leaving (escapeClosesPanel).
    await expect(page.locator('tui-dropdown')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(menu).toBeFocused();
  });

  test('the release menu opens beside its card, not over it', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, owner.api, planningUrl(project));

    const menu = page.getByTestId(`kn-release-${release.id}-menu`);
    await menu.click();
    const details = page.getByTestId(`kn-release-${release.id}-details`);
    await expect(details).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    const card = (await page.getByTestId(`kn-release-${release.id}`).boundingBox())!;
    const list = (await page.locator('tui-dropdown').boundingBox())!;
    expect(list.x >= card.x + card.width || list.x + list.width <= card.x).toBe(true);
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
  });

  test('the timeline numbers the sprints and selects a release', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release, sprints } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));

    const timeline = page.getByTestId('kn-planning-timeline');
    await expect(timeline.getByTestId(`kn-planning-timeline-sprint-${sprints[0].id}`)).toHaveText(
      '1',
    );
    await expect(
      timeline.getByTestId(`kn-planning-timeline-release-${release.id}`),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('shift to next sprint', () => {
  test('a planned story moves to the top of the next sprint from its menu', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const story = await owner.api.readyStory(project.id, { effort: 3 });
    await owner.api.planStory(project.id, story.id, sprints[0].id);
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId(`kn-plan-story-${story.uid}-open`).click();
    const drawer = page.getByTestId('kn-story-detail');
    await drawer.getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-shift-button').click();
    await expect(
      page.getByText(`${project.pkey}-${story.uid} moved to the next sprint.`).first(),
    ).toBeVisible();
    await showSprint(page, sprints[1]);
    await expect(
      page.getByTestId(`kn-sprint-${sprints[1].id}`).getByTestId(`kn-plan-story-${story.uid}`),
    ).toBeVisible();
  });
});

test.describe('auto planning', () => {
  // At 720 px the page scrolls under the open sprint menu (page header, release strip): the menu
  // moves while the click lands. The page fits at 900 px.
  test.use({ viewport: { width: 1280, height: 900 } });

  test('plans the backlog by rank up to the velocity, then unplan all returns the stories', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const [sprint] = sprints;
    for (let i = 0; i < 3; i++) {
      await owner.api.readyStory(project.id, { effort: 2 });
    }
    const ranked = (await owner.api.listStories(project.id, 'BACKLOG')).sort(
      (a, b) => a.rank - b.rank,
    );
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${sprint.id}-menu-autoplan`).click();
    await expect(dialog(page)).toContainText(`Auto planning of Sprint ${sprint.index}`);
    await page.getByTestId('kn-sprint-autoplan-velocity-input').fill('5');
    await page.getByTestId('kn-sprint-autoplan-submit-button').click();

    await expect(
      notification(
        page,
        `2 stories planned in Sprint ${sprint.index}. 1 estimated story left in the backlog.`,
      ),
    ).toBeVisible();
    for (const story of ranked.slice(0, 2)) {
      await expect(
        sprintList(page, sprint).getByTestId(`kn-plan-story-${story.uid}`),
      ).toBeVisible();
    }
    await expect(backlogList(page).getByTestId(`kn-plan-story-${ranked[2].uid}`)).toBeVisible();

    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${sprint.id}-menu-unplan-all`).click();
    await confirm(page, 'Unplan all');
    for (const story of ranked) {
      await expect(backlogList(page).getByTestId(`kn-plan-story-${story.uid}`)).toBeVisible();
    }
    expect(await owner.api.listSprintStories(project.id, sprint.id)).toHaveLength(0);
  });

  test('fills the waiting sprints of a release in order, then unplan all empties them', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, release, sprints } = await setup(owner.api);
    for (let i = 0; i < 5; i++) {
      await owner.api.readyStory(project.id, { effort: 2 });
    }
    const ranked = (await owner.api.listStories(project.id, 'BACKLOG')).sort(
      (a, b) => a.rank - b.rank,
    );
    await openAs(page, owner.api, planningUrl(project));

    await page.getByTestId('kn-page-menu-button').click();
    await page.getByTestId('kn-project-planning-autoplan-button').click();
    await expect(dialog(page)).toContainText(`Auto planning of ${release.name}`);
    await expect(page.getByTestId('kn-sprint-autoplan-hint')).toContainText('waiting sprints');
    await page.getByTestId('kn-sprint-autoplan-velocity-input').fill('4');
    await page.getByTestId('kn-sprint-autoplan-submit-button').click();

    await expect(
      notification(
        page,
        `5 stories planned in the sprints of ${release.name}. The backlog has no estimated story left.`,
      ),
    ).toBeVisible();
    const planned = async (index: number) =>
      (await owner.api.listSprintStories(project.id, sprints[index].id)).map((s) => s.id);
    expect(await planned(0)).toEqual(ranked.slice(0, 2).map((s) => s.id));
    expect(await planned(1)).toEqual(ranked.slice(2, 4).map((s) => s.id));
    expect(await planned(2)).toEqual([ranked[4].id]);
    await expect(
      sprintList(page, sprints[0]).getByTestId(`kn-plan-story-${ranked[0].uid}`),
    ).toBeVisible();

    const pageMenu = page.getByTestId('kn-page-menu-button');
    await pageMenu.click();
    await page.getByTestId('kn-project-planning-unplan-all-button').click();
    await confirm(page, 'Cancel');
    await expect(pageMenu).toBeFocused();
    // From the keyboard the entry has focus when the dialog opens.
    await pageMenu.press('Enter');
    await page.getByTestId('kn-project-planning-unplan-all-button').focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pageMenu).toBeFocused();

    const rowMenu = page.getByTestId(`kn-release-${release.id}-menu`);
    await rowMenu.click();
    await page.getByTestId(`kn-release-${release.id}-menu-unplan-all`).click();
    await confirm(page, 'Cancel');
    await expect(rowMenu).toBeFocused();
    await rowMenu.click();
    await page.getByTestId(`kn-release-${release.id}-menu-unplan-all`).click();
    await expect(dialog(page)).toContainText('5 stories of its waiting sprints');
    await confirm(page, 'Unplan all');
    await expect(
      notification(page, `5 stories of ${release.name} went back to the backlog.`),
    ).toBeVisible();
    for (const story of ranked) {
      await expect(backlogList(page).getByTestId(`kn-plan-story-${story.uid}`)).toBeVisible();
    }
    const backlog = (await owner.api.listStories(project.id, 'BACKLOG')).sort(
      (a, b) => a.rank - b.rank,
    );
    expect(backlog.map((s) => s.id)).toEqual(ranked.map((s) => s.id));
  });
});

test.describe('auto planning that plans nothing', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('says the waiting sprints are full, or that no story is estimated', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, release, sprints } = await setup(owner.api);
    for (const sprint of sprints) {
      const story = await owner.api.readyStory(project.id, { effort: 3 });
      await owner.api.planStory(project.id, story.id, sprint.id);
    }
    await owner.api.readyStory(project.id, { effort: 2 });
    await openAs(page, owner.api, planningUrl(project));

    const autoPlan = async () => {
      await page.getByTestId('kn-page-menu-button').click();
      await page.getByTestId('kn-project-planning-autoplan-button').click();
      await page.getByTestId('kn-sprint-autoplan-velocity-input').fill('3');
      await page.getByTestId('kn-sprint-autoplan-submit-button').click();
    };
    await autoPlan();
    await expect(
      notification(
        page,
        `The waiting sprints of ${release.name} are already full at the planned velocity: ` +
          'the next estimated story of the backlog does not fit, so nothing was planned. ' +
          '1 estimated story left in the backlog.',
      ),
    ).toBeVisible();

    const [left] = await owner.api.listStories(project.id, 'BACKLOG');
    await owner.api.send('DELETE', `/api/v1/projects/${project.id}/stories/${left.id}`);
    await page.reload();
    await autoPlan();
    await expect(
      notification(
        page,
        `The backlog has no estimated story: nothing was planned in ${release.name}.`,
      ),
    ).toBeVisible();
  });
});

test.describe('release menu on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('opens in a dialog instead of over its release card', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));

    const menu = page.getByTestId(`kn-release-${release.id}-menu`);
    await menu.click();
    await expect(dialog(page)).toContainText(`Actions for release ${release.name}`);
    await dialog(page).getByTestId(`kn-release-${release.id}-menu-autoplan`).click();
    await expect(
      page.getByRole('dialog', { name: `Auto planning of ${release.name}` }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(menu).toBeFocused();
  });

  test('a notification moves off the menu button that got the focus back', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api);
    await openAs(page, owner.api, planningUrl(project));
    const menu = page.getByTestId(`kn-release-${release.id}-menu`);
    // The release card sits at the bottom of the screen, where notifications stack.
    await menu.evaluate((element) => element.scrollIntoView({ block: 'end' }));

    await menu.click();
    await dialog(page).getByTestId(`kn-release-${release.id}-menu-autoplan`).click();
    await page.getByTestId('kn-sprint-autoplan-velocity-input').fill('5');
    await page.getByTestId('kn-sprint-autoplan-submit-button').click();
    const alert = page.locator('tui-notification-alert');
    await expect(alert).toBeVisible();
    await expect(menu).toBeFocused();
    await alert.evaluate((element) =>
      Promise.all(element.getAnimations({ subtree: true }).map((a) => a.finished)),
    );
    const button = (await menu.boundingBox())!;
    const shown = (await alert.boundingBox())!;
    expect(button.y + button.height <= shown.y || shown.y + shown.height <= button.y).toBe(true);
    // A phone has no room beside an 18rem toast: it takes the screen width.
    expect(shown.width).toBeGreaterThanOrEqual(375 - 32);
  });
});

test.describe('list mode', () => {
  test('backlog and sprint rows show their name and keep their state in the row', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    const long = ' pay an order by card with three-step authentication on every bank';
    const waiting = await owner.api.readyStory(project.id, {
      name: uniq('wait') + long,
      effort: 100,
    });
    const planned = await owner.api.readyStory(project.id, {
      name: uniq('plan') + long,
      effort: 1,
    });
    await owner.api.planStory(project.id, planned.id, sprints[0].id);
    await openAs(page, owner.api, planningUrl(project));
    await page.getByTestId('kn-project-planning-mode-list').click();
    for (const width of [768, 1280, 3440]) {
      await page.setViewportSize({ width, height: 900 });
      await showSprint(page, sprints[0]);
      await expectReadableListRow(
        backlogList(page).getByTestId(`kn-plan-story-${waiting.uid}`),
        `kn-plan-story-${waiting.uid}`,
      );
      await expectReadableListRow(
        sprintList(page, sprints[0]).getByTestId(`kn-plan-story-${planned.uid}`),
        `kn-plan-story-${planned.uid}`,
      );
    }
  });
});
