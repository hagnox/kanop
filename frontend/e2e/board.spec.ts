// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  Locator,
  Page,
  TestProject,
  TestSprint,
  TestTask,
  TestUser,
  addDays,
  dialog,
  expect,
  openAs,
  shownTags,
  expectReadableTag,
  test,
  today,
  uniq,
} from './fixtures';

const boardUrl = (project: TestProject) => `/projects/${project.id}/board`;
const cardByName = (page: Page, name: string) =>
  page.locator('article[data-testid^="kn-task-card-"]').filter({ hasText: name });
const card = (page: Page, task: TestTask) => page.getByTestId(`kn-task-card-${task.uid}`);
const cell = (page: Page, rowKey: string, state: string) =>
  page.getByTestId(`kn-board-cell-${rowKey}-${state}`);
const storyRow = (story: { id: number }) => `story-${story.id}`;
const announcer = (page: Page) => page.getByTestId('kn-project-board-announcer');

async function setup(
  api: Api,
  options: { activate?: boolean; stories?: number; secondSprint?: boolean } = {},
) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id);
  const sprint = await api.createSprint(project.id, release.id, {
    startDate: today(),
    endDate: addDays(13),
  });
  let second: TestSprint | undefined;
  if (options.secondSprint) {
    second = await api.createSprint(project.id, release.id, {
      startDate: addDays(14),
      endDate: addDays(27),
    });
  }
  const stories = [];
  for (let index = 0; index < (options.stories ?? 1); index++) {
    const story = await api.readyStory(project.id, { effort: 3 });
    await api.planStory(project.id, story.id, sprint.id);
    stories.push(story);
  }
  const start = async () => {
    await api.activateSprint(project.id, sprint.id);
  };
  if (options.activate) {
    await start();
  }
  return { project, release, sprint, second, stories, start };
}

async function member(owner: { api: Api }, project: TestProject, user: TestUser, role: string) {
  await owner.api.setRoles(project.id, user.id, [role]);
}

async function dragCard(page: Page, source: Locator, target: Locator, where: 'center' | 'top') {
  // Urgent and recurrent swimlanes come first (legacy order): story rows may start below the fold.
  await source.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height - 6;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 5 });
  // Lets a permitted drag start before moving (a forbidden one simply never shows a preview).
  await page
    .locator('.cdk-drag-preview')
    .waitFor({ timeout: 1000 })
    .catch(() => undefined);
  // Task notes wrap in their cell: "top" drops on the left part of the target note.
  await page.mouse.move(
    where === 'top' ? to.x + to.width / 4 : to.x + to.width / 2,
    where === 'top' ? to.y + to.height / 2 : to.y + Math.min(to.height / 2, 30),
    { steps: 25 },
  );
  await page.mouse.up();
}

async function openMenuAndPick(page: Page, task: TestTask, option: string) {
  const menu = page.getByTestId(`kn-task-card-${task.uid}-menu`);
  await menu.focus();
  await page.keyboard.press('Enter');
  const item = page.getByTestId(`kn-task-card-${task.uid}-${option}`);
  await expect(item).toBeVisible();
  await item.focus();
  await page.keyboard.press('Enter');
}

async function openTask(page: Page, task: TestTask) {
  await page.getByTestId(`kn-task-card-${task.uid}-open`).click();
  await expect(page.getByTestId('kn-task-detail')).toBeVisible();
  await expect(page.getByTestId('kn-task-detail-form')).toBeVisible();
}

const closeTask = async (page: Page) => {
  await page.getByTestId('kn-task-detail-close-button').click();
  await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
};

test.describe('sprint selection and header', () => {
  test('a legacy taskboard link opens the board', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, `/projects/${project.id}/taskboard`);
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/board`));
    await expect(page.getByRole('heading', { name: 'Task board', level: 1 })).toBeVisible();
  });

  test('defaults to the activated sprint and shows remaining against initial time', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    const sprints = await owner.api.generateSprints(project.id, release.id);
    const story = await owner.api.readyStory(project.id);
    await owner.api.planStory(project.id, story.id, sprints[0].id);
    const first = await owner.api.createStoryTask(project.id, story.id, { estimation: 4 });
    await owner.api.createStoryTask(project.id, story.id, { estimation: 6 });
    await owner.api.activateSprint(project.id, sprints[0].id);

    await openAs(page, owner.api, boardUrl(project));
    await expect(page.getByTestId('kn-project-board-sprint-button')).toHaveText('Sprint 1');
    await expect(page.getByTestId('kn-project-board-sprint-state')).toHaveText(/In progress/);
    await expect(page.getByTestId('kn-project-board-filter')).toHaveText(/All tasks\s*\(2\)/);
    await expect(page.getByTestId('kn-project-board-remaining')).toContainText(
      '10 h remaining, initially 10 h',
    );

    await owner.api.put(`/api/v1/projects/${project.id}/tasks/${first.id}/estimation`, {
      estimation: 1,
    });
    await page.reload();
    await expect(page.getByTestId('kn-project-board-remaining')).toContainText(
      '7 h remaining, initially 10 h',
    );
  });

  test('the picker switches to another sprint', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, release } = await setup(owner.api, { activate: true, secondSprint: true });
    const later = await owner.api.createRelease(project.id, {
      startDate: addDays(90),
      endDate: addDays(120),
    });
    const laterSprint = await owner.api.createSprint(project.id, later.id, {
      startDate: addDays(90),
      endDate: addDays(103),
    });
    await openAs(page, owner.api, boardUrl(project));
    const button = page.getByTestId('kn-project-board-sprint-button');
    await expect(button).toHaveText('Sprint 1');
    await expect(button).toHaveAccessibleName(`Sprint 1, ${release.name}: choose a sprint`);
    await expect(page.getByTestId('kn-project-board-goal')).toBeVisible();

    await button.press('Enter');
    const options = page.getByTestId(/^kn-project-board-sprint-option-/);
    await expect(options).toHaveCount(3);
    const groups = page
      .locator('tui-data-list', { has: options.first() })
      .getByRole('group')
      .and(page.locator('[aria-label]'));
    await expect(groups).toHaveCount(2);
    await expect(groups.nth(0)).toHaveAttribute('aria-label', release.name);
    await expect(groups.nth(1)).toHaveAttribute('aria-label', later.name);
    await expect(
      groups.nth(1).getByTestId(`kn-project-board-sprint-option-${laterSprint.id}`),
    ).toBeVisible();
    await expect(options.first()).toContainText('In progress');
    await expect(options.nth(1)).toContainText(/\d{4}/);
    await expect(options.first()).toHaveAttribute('aria-current', 'true');
    await page
      .getByRole('option', { name: /Sprint 2/ })
      .first()
      .click();
    await expect(button).toHaveText('Sprint 2');
    await expect(button).toBeFocused();
    await expect(page.getByTestId('kn-project-board-sprint-state')).toHaveText(
      /Planned|Wait|To do/i,
    );
    await expect(page.getByTestId('kn-project-board-not-running-notice')).toBeVisible();
  });

  test('without a running sprint, defaults to the next waiting sprint', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project } = await setup(owner.api, { secondSprint: true });
    await openAs(page, owner.api, boardUrl(project));
    await expect(page.getByTestId('kn-project-board-sprint-button')).toHaveText('Sprint 1');
    await expect(page.getByTestId('kn-project-board-not-running-notice')).toBeVisible();
  });
});

test.describe('sprint not started', () => {
  test('shows a notice, allows creating and editing tasks but not moving them', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api);
    const [story] = stories;
    const existing = await owner.api.createStoryTask(project.id, story.id, { name: uniq('wait') });
    await openAs(page, owner.api, boardUrl(project));

    await expect(page.getByTestId('kn-project-board-not-running-notice')).toBeVisible();

    const name = uniq('new-task');
    await page.getByTestId(`kn-board-story-${story.uid}-add-task`).click();
    await page.getByTestId('kn-task-create-name-input').fill(name);
    await page.getByTestId('kn-task-create-estimation-input').fill('3');
    await page.getByTestId('kn-task-create-submit-button').click();
    await expect(
      cell(page, storyRow(story), 'TODO').getByText(name, { exact: true }),
    ).toBeVisible();

    await openTask(page, existing);
    const renamed = uniq('renamed');
    await page.getByTestId('kn-task-detail-name-input').fill(renamed);
    await page.getByTestId('kn-task-detail-save-button').click();
    await closeTask(page);
    await expect(cardByName(page, renamed)).toBeVisible();

    await dragCard(
      page,
      card(page, existing),
      cell(page, storyRow(story), 'IN_PROGRESS'),
      'center',
    );
    await expect(
      cell(page, storyRow(story), 'TODO').getByText(renamed, { exact: true }),
    ).toBeVisible();
    expect((await owner.api.getTask(project.id, existing.id)).state).toBe('TODO');
  });
});

test.describe('creating and editing tasks', () => {
  test('creates story, urgent and recurrent tasks', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    await openAs(page, owner.api, boardUrl(project));

    const storyTask = uniq('story-task');
    await page.getByTestId(`kn-board-story-${story.uid}-add-task`).click();
    await page.getByTestId('kn-task-create-name-input').fill(storyTask);
    await page.getByTestId('kn-task-create-estimation-input').fill('5');
    await page.getByTestId('kn-task-create-submit-button').click();
    const created = cardByName(page, storyTask);
    await expect(cell(page, storyRow(story), 'TODO').locator(created)).toBeVisible();
    await expect(created.getByText('5 h')).toBeVisible();

    // Empty urgent and recurrent lanes are one thin row, their add button in the lane header.
    for (const lane of ['URGENT', 'RECURRENT']) {
      const box = (await page.getByTestId(`kn-board-row-${lane}`).boundingBox())!;
      expect(box.height).toBeLessThan(100);
    }
    const urgent = uniq('urgent');
    await page.getByTestId('kn-board-URGENT-add-task').click();
    await page.getByTestId('kn-task-create-name-input').fill(urgent);
    await page.getByTestId('kn-task-create-submit-button').click();
    await expect(cell(page, 'URGENT', 'TODO').locator(cardByName(page, urgent))).toBeVisible();
    // With a task the lane is a card high again, the "+" note closing its To do cell.
    await expect(page.getByTestId('kn-board-URGENT-add-task')).toHaveClass(/add-card/);

    const recurrent = uniq('recurrent');
    await page.getByTestId('kn-board-RECURRENT-add-task').click();
    await page.getByTestId('kn-task-create-name-input').fill(recurrent);
    await page.getByTestId('kn-task-create-submit-button').click();
    await expect(
      cell(page, 'RECURRENT', 'TODO').locator(cardByName(page, recurrent)),
    ).toBeVisible();

    const tasks = await owner.api.listSprintTasks(
      project.id,
      await listSprintId(owner.api, project),
    );
    expect(tasks.map((task) => task.type).sort()).toEqual(['RECURRENT', 'STORY', 'URGENT']);
  });

  test('edits a task, quick edits the remaining time and blocks then unblocks it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id, { estimation: 4 });
    await openAs(page, owner.api, boardUrl(project));

    await openTask(page, task);
    const renamed = uniq('edited');
    await page.getByTestId('kn-task-detail-name-input').fill(renamed);
    await page.getByTestId('kn-task-detail-description-input').fill('Details');
    await page.getByTestId('kn-task-detail-save-button').click();
    await expect(cardByName(page, renamed)).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).estimation).toBe(4);

    await page.getByTestId('kn-task-detail-remaining-input').fill('7');
    await page.getByTestId('kn-task-detail-remaining-button').click();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-remaining`)).toHaveText(
      'Remaining time 7 h',
    );
    await expect(page.getByTestId(`kn-board-story-${story.uid}-remaining`)).toHaveText('7 h');

    await page.getByTestId('kn-task-detail-block-button').click();
    await expect(page.getByTestId('kn-task-detail-blocked')).toBeVisible();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-blocked`)).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).blocked).toBe(true);

    await page.getByTestId('kn-task-detail-block-button').click();
    await expect(page.getByTestId('kn-task-detail-blocked')).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${task.uid}-blocked`)).toHaveCount(0);
    expect((await owner.api.getTask(project.id, task.id)).blocked).toBe(false);
  });

  test('takes then releases a task', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const task = await owner.api.createStoryTask(project.id, stories[0].id);
    await openAs(page, owner.api, boardUrl(project));
    await expect(page.getByTestId(`kn-task-card-${task.uid}-unassigned`)).toBeVisible();

    await openTask(page, task);
    await page.getByTestId('kn-task-detail-take-button').click();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-responsible`)).toBeVisible();
    await expect(page.getByTestId('kn-task-detail-responsible')).toContainText(
      owner.user.firstName,
    );
    expect((await owner.api.getTask(project.id, task.id)).responsible?.id).toBe(owner.user.id);

    await page.getByTestId('kn-task-detail-release-button').click();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-unassigned`)).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).responsible).toBeNull();
  });
});

test.describe('moving tasks with the mouse', () => {
  // The same board width as a 1280 px window had before the project sidebar took 240 px of it.
  test.use({ viewport: { width: 1520, height: 720 } });

  test('drags a task to in progress, which assigns it and announces the move', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id);
    await openAs(page, owner.api, boardUrl(project));

    await dragCard(page, card(page, task), cell(page, storyRow(story), 'IN_PROGRESS'), 'center');
    await expect(
      cell(page, storyRow(story), 'IN_PROGRESS').locator(card(page, task)),
    ).toBeVisible();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-responsible`)).toBeVisible();
    await expect(announcer(page)).toContainText(
      `Task ${project.pkey}-T${task.uid} moved to In progress`,
    );
    const saved = await owner.api.getTask(project.id, task.id);
    expect(saved.state).toBe('IN_PROGRESS');
    expect(saved.responsible?.id).toBe(owner.user.id);
  });

  test('reorders tasks inside a column and keeps the order after a reload', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprint, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const a = await owner.api.createStoryTask(project.id, story.id, { name: uniq('a') });
    const b = await owner.api.createStoryTask(project.id, story.id, { name: uniq('b') });
    await openAs(page, owner.api, boardUrl(project));
    const todo = cell(page, storyRow(story), 'TODO');
    await expect(todo.locator('article')).toHaveCount(2);

    await dragCard(page, card(page, b), card(page, a), 'top');
    await expect
      .poll(async () => {
        const tasks = await owner.api.listSprintTasks(project.id, sprint.id);
        return tasks.filter((task) => task.state === 'TODO').map((task) => task.id);
      })
      .toEqual([b.id, a.id]);

    await page.reload();
    await expect(todo.locator('article').first()).toHaveAttribute(
      'data-testid',
      `kn-task-card-${b.uid}`,
    );
  });

  test('dragging to done sets the remaining time to zero', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id, { estimation: 5 });
    await owner.api.createStoryTask(project.id, story.id);
    await owner.api.setTaskState(project.id, task.id, 'IN_PROGRESS');
    await openAs(page, owner.api, boardUrl(project));

    await dragCard(page, card(page, task), cell(page, storyRow(story), 'DONE'), 'center');
    await expect(cell(page, storyRow(story), 'DONE').locator(card(page, task))).toBeVisible();
    // A done card no longer shows a remaining time.
    await expect(
      cell(page, storyRow(story), 'DONE').getByTestId(`kn-task-card-${task.uid}-remaining`),
    ).toHaveCount(0);
    await expect
      .poll(async () => (await owner.api.getTask(project.id, task.id)).state)
      .toBe('DONE');
    const saved = await owner.api.getTask(project.id, task.id);
    expect(saved.estimation ?? 0).toBe(0);
  });

  test('a remaining time of zero on a task in progress moves it to done', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id, { estimation: 3 });
    await owner.api.createStoryTask(project.id, story.id);
    await owner.api.setTaskState(project.id, task.id, 'IN_PROGRESS');
    await openAs(page, owner.api, boardUrl(project));

    await openTask(page, task);
    await page.getByTestId('kn-task-detail-remaining-input').fill('0');
    await page.getByTestId('kn-task-detail-remaining-button').click();
    await expect(cell(page, storyRow(story), 'DONE').locator(card(page, task))).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).state).toBe('DONE');
  });

  test('the story becomes done once all its tasks are done', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const first = await owner.api.createStoryTask(project.id, story.id);
    const second = await owner.api.createStoryTask(project.id, story.id);
    await owner.api.setTaskState(project.id, first.id, 'DONE');
    await openAs(page, owner.api, boardUrl(project));
    await expect(page.getByTestId(`kn-board-story-${story.uid}-state`)).toHaveText('In progress');

    await dragCard(page, card(page, second), cell(page, storyRow(story), 'DONE'), 'center');
    await expect(page.getByTestId(`kn-board-story-${story.uid}-state`)).toHaveText('Done');
    expect(
      (await owner.api.listSprintStories(project.id, await listSprintId(owner.api, project)))[0]
        .state,
    ).toBe('DONE');
  });
});

test.describe('permissions', () => {
  test('a team member cannot move or take a task assigned to someone else but can take a free one', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const tm1 = await newUser();
    const tm2 = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    await member(owner, project, tm1.user, 'TEAM_MEMBER');
    await member(owner, project, tm2.user, 'TEAM_MEMBER');
    const assigned = await owner.api.createStoryTask(project.id, story.id);
    const free = await owner.api.createStoryTask(project.id, story.id);
    await tm1.api.takeTask(project.id, assigned.id);
    await tm1.api.setTaskState(project.id, assigned.id, 'IN_PROGRESS');
    await openAs(page, tm2.api, boardUrl(project));

    await expect(
      cell(page, storyRow(story), 'IN_PROGRESS').locator(card(page, assigned)),
    ).toBeVisible();
    await dragCard(page, card(page, assigned), cell(page, storyRow(story), 'DONE'), 'center');
    await expect(
      cell(page, storyRow(story), 'IN_PROGRESS').locator(card(page, assigned)),
    ).toBeVisible();
    expect((await owner.api.getTask(project.id, assigned.id)).state).toBe('IN_PROGRESS');
    const menu = page.getByTestId(`kn-task-card-${assigned.uid}-menu`);
    if (await menu.count()) {
      await menu.click();
      await expect(page.getByTestId(`kn-task-card-${assigned.uid}-move-DONE`)).toHaveCount(0);
      await page.keyboard.press('Escape');
    }

    await openTask(page, assigned);
    await expect(page.getByTestId('kn-task-detail-take-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-task-detail-release-button')).toHaveCount(0);
    await closeTask(page);
    await expect(tm2.api.takeTask(project.id, assigned.id)).rejects.toThrow();
    expect((await owner.api.getTask(project.id, assigned.id)).responsible?.id).toBe(tm1.user.id);

    await openTask(page, free);
    await page.getByTestId('kn-task-detail-take-button').click();
    await expect(page.getByTestId(`kn-task-card-${free.uid}-responsible`)).toBeVisible();
    expect((await owner.api.getTask(project.id, free.id)).responsible?.id).toBe(tm2.user.id);
  });

  test('a stakeholder sees the board without any write action', async ({ page, newUser }) => {
    const owner = await newUser();
    const sh = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    await member(owner, project, sh.user, 'STAKEHOLDER');
    const task = await owner.api.createStoryTask(project.id, story.id);
    await openAs(page, sh.api, boardUrl(project));

    await expect(page.getByTestId('kn-project-board-readonly-notice')).toBeVisible();
    await expect(card(page, task)).toBeVisible();
    await expect(page.getByTestId(`kn-board-story-${story.uid}-add-task`)).toHaveCount(0);
    await expect(page.getByTestId('kn-board-URGENT-add-task')).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${task.uid}-menu`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-board-story-${story.uid}-done`)).toHaveCount(0);

    await dragCard(page, card(page, task), cell(page, storyRow(story), 'IN_PROGRESS'), 'center');
    await expect(cell(page, storyRow(story), 'TODO').locator(card(page, task))).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).state).toBe('TODO');

    await openTask(page, task);
    await expect(page.getByTestId('kn-task-detail-readonly')).toBeVisible();
    await expect(page.getByTestId('kn-task-detail-more-button')).toHaveCount(0);
  });

  test('only the Product Owner deletes a done task, after a named confirmation', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true, stories: 1 });
    const [story] = stories;
    await member(owner, project, tm.user, 'TEAM_MEMBER');
    await owner.api.createStoryTask(project.id, story.id);
    const name = uniq('finished');
    const done = await tm.api.createStoryTask(project.id, story.id, { name });
    await tm.api.setTaskState(project.id, done.id, 'DONE');

    await openAs(page, tm.api, boardUrl(project));
    await openTask(page, done);
    await page.getByTestId('kn-task-detail-more-button').click();
    await expect(page.getByTestId('kn-task-detail-copy-button')).toBeVisible();
    await expect(page.getByTestId('kn-task-detail-delete-button')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await closeTask(page);

    await openAs(page, owner.api, boardUrl(project));
    await openTask(page, done);
    await page.getByTestId('kn-task-detail-more-button').click();
    await page.getByTestId('kn-task-detail-delete-button').click();
    await expect(dialog(page)).toContainText(`Delete task ${project.pkey}‑T${done.uid}?`);
    await expect(dialog(page)).toContainText(name);
    await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(card(page, done)).toHaveCount(0);
    const response = await owner.api.send('GET', `/api/v1/projects/${project.id}/tasks/${done.id}`);
    expect(response.status()).toBe(404);
  });
});

test.describe('keyboard', () => {
  test('moves a task with the Move to menu and announces it', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id);
    await owner.api.createStoryTask(project.id, story.id);
    await openAs(page, owner.api, boardUrl(project));

    await openMenuAndPick(page, task, 'move-IN_PROGRESS');
    await expect(
      cell(page, storyRow(story), 'IN_PROGRESS').locator(card(page, task)),
    ).toBeVisible();
    await expect(announcer(page)).toHaveText(
      `Task ${project.pkey}-T${task.uid} moved to In progress.`,
    );
    expect((await owner.api.getTask(project.id, task.id)).state).toBe('IN_PROGRESS');
  });

  test('reorders with the up and down items and announces the position', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprint, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const a = await owner.api.createStoryTask(project.id, story.id, { name: uniq('a') });
    const b = await owner.api.createStoryTask(project.id, story.id, { name: uniq('b') });
    await openAs(page, owner.api, boardUrl(project));
    const order = async () =>
      (await owner.api.listSprintTasks(project.id, sprint.id))
        .filter((task) => task.state === 'TODO')
        .map((task) => task.id);

    await openMenuAndPick(page, b, 'up');
    await expect(announcer(page)).toHaveText(`Task ${project.pkey}-T${b.uid} moved to position 1.`);
    await expect.poll(order).toEqual([b.id, a.id]);

    await openMenuAndPick(page, b, 'down');
    await expect(announcer(page)).toHaveText(`Task ${project.pkey}-T${b.uid} moved to position 2.`);
    await expect.poll(order).toEqual([a.id, b.id]);
  });
});

test.describe('story rows', () => {
  test('the lane header lines the story names up and folds the tags after them into "+n" before cutting a name', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const tags = ['frontend', 'payments-provider', 'observability', 'security'];
    await api.createTags(project.id, tags);
    const first = await api.readyStory(project.id, { name: 'Short one', tags: ['frontend'] });
    for (let i = 0; i < 8; i++) {
      await api.createStory(project.id, { name: `Filler ${i}` });
    }
    // Story 10: a key one digit longer than story 1's.
    const story = await api.readyStory(project.id, {
      name: 'A story name long enough to need an ellipsis on a phone screen',
      tags,
    });
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    for (const planned of [first, story]) {
      await api.planStory(project.id, planned.id, sprint.id);
    }
    await api.activateSprint(project.id, sprint.id);
    await api.createStoryTask(project.id, story.id);
    await api.createStoryTask(project.id, first.id);

    const lane = page.getByTestId(`kn-board-row-${storyRow(story)}`);
    const open = page.getByTestId(`kn-board-story-${story.uid}-open`);
    const firstName = page.getByTestId(`kn-board-story-${first.uid}-open`).locator('.story-name');
    const row = page.getByTestId(`kn-board-story-${story.uid}-tags`);
    let wide = 0;
    for (const width of [375, 1280, 3440]) {
      await page.setViewportSize({ width, height: 900 });
      await openAs(page, api, boardUrl(project));
      await expect(row).toBeVisible();
      const visible = await shownTags(row);
      wide = visible.length;
      for (const tag of visible) {
        expectReadableTag(tag, `${width}`);
      }
      const more = tags.length - visible.length;
      if (more > 0) {
        await expect(row.getByTestId('kn-note-tags-more')).toHaveText(`+${more}`);
      }
      const key = (await open.locator('.uid').boundingBox())!;
      const name = (await open.locator('.story-name').boundingBox())!;
      const tagBox = (await row.boundingBox())!;
      const menu = (await page.getByTestId(`kn-board-story-${story.uid}-menu`).boundingBox())!;
      expect(name.x, `${width}`).toBeGreaterThanOrEqual(key.x + key.width);
      expect(tagBox.x, `${width}`).toBeGreaterThanOrEqual(name.x + name.width);
      expect(tagBox.x + tagBox.width, `${width}`).toBeLessThanOrEqual(menu.x);
      expect(Math.abs((await firstName.boundingBox())!.x - name.x), `${width}`).toBeLessThan(1);
      if (width === 3440) {
        // Plenty of room left in the lane: no tag is cut, not even by a fraction of a pixel, and
        // every tag shows, past the three of a sticky note.
        expect(visible.filter((tag) => tag.cut).map((tag) => tag.name)).toEqual([]);
        expect(visible, `${width}`).toHaveLength(tags.length);
      }
      if (width === 375) {
        // The name keeps the room: the tags fold into "+n" alone first.
        expect(visible, `${width}`).toHaveLength(0);
        await expect(row.getByTestId('kn-note-tags-more')).toHaveText(`+${tags.length}`);
      }
      await expect(lane).toBeVisible();
    }

    // On the same page: the tags dropped on a narrow screen come back when it widens, as many
    // as a page opened wide shows.
    await page.setViewportSize({ width: 375, height: 900 });
    await expect.poll(async () => (await shownTags(row)).length).toBeLessThan(wide);
    await page.setViewportSize({ width: 3440, height: 900 });
    await expect.poll(async () => (await shownTags(row)).length).toBe(wide);
  });

  test('the Product Owner marks a story done then undone, a team member cannot', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    await member(owner, project, tm.user, 'TEAM_MEMBER');
    await owner.api.createStoryTask(project.id, story.id);
    await openAs(page, owner.api, boardUrl(project));

    await expect(page.getByTestId(`kn-board-story-${story.uid}-done`)).toHaveText('Mark as Done');
    await page.getByTestId(`kn-board-story-${story.uid}-done`).click();
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText('not done');
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(page.getByTestId(`kn-board-story-${story.uid}-state`)).toHaveText('Done');
    await expect(page.getByTestId(`kn-board-story-${story.uid}-undone`)).toHaveText(
      'Mark as In progress',
    );

    const other = await browser.newPage();
    await openAs(other, tm.api, boardUrl(project));
    await expect(other.getByTestId(`kn-board-story-${story.uid}-state`)).toHaveText('Done');
    await expect(other.getByTestId(`kn-board-story-${story.uid}-undone`)).toHaveCount(0);
    await other.close();

    await page.getByTestId(`kn-board-story-${story.uid}-undone`).click();
    await expect(page.getByTestId(`kn-board-story-${story.uid}-state`)).toHaveText('In progress');
    await expect(page.getByTestId(`kn-board-story-${story.uid}-done`)).toBeVisible();
  });

  test('the story header shows the overview and its counters open the detail tabs', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const base = `/api/v1/projects/${project.id}/stories/${story.id}`;
    const first = await owner.api.createStoryTask(project.id, story.id);
    await owner.api.createStoryTask(project.id, story.id);
    await owner.api.setTaskState(project.id, first.id, 'DONE');
    await owner.api.post(`${base}/acceptance-tests`, { name: uniq('test'), description: '' });
    await owner.api.post(`${base}/comments`, { body: 'First' });
    await owner.api.post(`${base}/comments`, { body: 'Second' });
    await owner.api.post(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Guide'),
      body: `Ships ${project.pkey}-${story.uid}`,
    });
    await openAs(page, owner.api, boardUrl(project));

    const part = (name: string) => page.getByTestId(`kn-board-story-${story.uid}-${name}`);
    await expect(part('effort')).toHaveText('Effort 3');
    await expect(part('test-state')).toHaveAttribute('data-state', 'TO_CHECK');
    await expect(part('docs')).toHaveText('1');
    await expect(part('comments')).toHaveText('2');
    await expect(part('tests')).toHaveText('1');
    await expect(part('tasks')).toHaveText('2');
    await expect(part('progress')).toContainText('1/2');

    await part('comments').click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-comments')).toBeVisible();
    await expect(page).toHaveURL(/tab=comments/);
    await part('tests').click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-tests')).toBeVisible();
    await part('tasks').click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-tasks')).toBeVisible();
    await part('docs').click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-docs')).toBeVisible();
  });

  test('the story menu runs the permitted actions, a stakeholder only gets details and link', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const sh = await newUser();
    const { project, stories } = await setup(owner.api, {
      activate: true,
      stories: 3,
      secondSprint: true,
    });
    const [shifted, unplanned, kept] = stories;
    await member(owner, project, sh.user, 'STAKEHOLDER');
    const started = await owner.api.createStoryTask(project.id, unplanned.id);
    await owner.api.setTaskState(project.id, started.id, 'IN_PROGRESS');
    await openAs(page, owner.api, boardUrl(project));

    const pick = async (uid: number, action: string) => {
      await page.getByTestId(`kn-board-story-${uid}-menu`).click();
      await page.getByTestId(`kn-board-story-${uid}-menu-${action}`).click();
      await expect(page.getByTestId(`kn-board-story-${uid}-menu-${action}`)).toHaveCount(0);
    };

    await pick(shifted.uid, 'shiftToNext');
    await expect(announcer(page)).toContainText('moved to the next sprint');
    await expect(page.getByTestId(`kn-board-row-${storyRow(shifted)}`)).toHaveCount(0);

    await pick(unplanned.uid, 'unplan');
    await expect(dialog(page)).toContainText('in progress');
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(page.getByTestId(`kn-board-row-${storyRow(unplanned)}`)).toHaveCount(0);

    const other = await browser.newPage();
    await openAs(other, sh.api, boardUrl(project));
    await other.getByTestId(`kn-board-story-${kept.uid}-menu`).click();
    await expect(other.locator(`[data-testid^="kn-board-story-${kept.uid}-menu-"]`)).toHaveCount(2);
    await expect(other.getByTestId(`kn-board-story-${kept.uid}-menu-details`)).toBeVisible();
    await expect(other.getByTestId(`kn-board-story-${kept.uid}-menu-copyPermalink`)).toBeVisible();
    await other.close();
  });

  test('opens the story drawer from the board', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    await openAs(page, owner.api, boardUrl(project));

    await page.getByTestId(`kn-board-story-${story.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail')).toBeVisible();
  });
});

test.describe('read-only boards', () => {
  test('a closed sprint shows the done notice and no write action', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprint, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id);
    await owner.api.setTaskState(project.id, task.id, 'DONE');
    await owner.api.closeSprint(project.id, sprint.id);
    await openAs(page, owner.api, boardUrl(project));

    await expect(page.getByTestId('kn-project-board-done-notice')).toBeVisible();
    await expect(card(page, task)).toBeVisible();
    await expect(page.getByTestId(`kn-board-story-${story.uid}-add-task`)).toHaveCount(0);
    await expect(page.getByTestId('kn-board-URGENT-add-task')).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${task.uid}-menu`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-board-story-${story.uid}-undone`)).toHaveCount(0);
  });

  test('an archived project shows the archived notice and no write action', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    const task = await owner.api.createStoryTask(project.id, story.id);
    await owner.api.post(`/api/v1/projects/${project.id}/archive`);
    await openAs(page, owner.api, boardUrl(project));

    await expect(page.getByTestId('kn-project-board-archived-notice')).toBeVisible();
    await expect(card(page, task)).toBeVisible();
    await expect(page.getByTestId(`kn-board-story-${story.uid}-add-task`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${task.uid}-menu`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-board-story-${story.uid}-done`)).toHaveCount(0);
  });
});

test.describe('narrow screens', () => {
  test('on a phone the task menu gives the focus back to its button after a dialog it opens', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true, stories: 1 });
    const task = await owner.api.createStoryTask(project.id, stories[0].id);
    await page.setViewportSize({ width: 375, height: 812 });
    await openAs(page, owner.api, boardUrl(project));

    const menu = page.getByTestId(`kn-task-card-${task.uid}-menu`);
    await menu.click();
    await dialog(page).getByTestId(`kn-task-card-${task.uid}-remove`).click();
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText('will be deleted');
    await page.getByTestId('kn-confirm-dialog-no').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(menu).toBeFocused();
    await expect(card(page, task)).toBeVisible();
  });

  test('scrolls horizontally at 768px while the story column stays in place', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, stories } = await setup(owner.api, { activate: true });
    const [story] = stories;
    await owner.api.createStoryTask(project.id, story.id);
    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, owner.api, boardUrl(project));

    const scroller = page.getByTestId('kn-project-board-scroller');
    const open = page.getByTestId(`kn-board-story-${story.uid}-open`);
    await expect(open).toBeVisible();
    const metrics = await scroller.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
    }));
    expect(metrics.scroll).toBeGreaterThan(metrics.client);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    const before = (await open.boundingBox())!;
    await scroller.evaluate((el) => (el.scrollLeft = 120));
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    const after = (await open.boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  });
});

test.describe('story lane header', () => {
  const LONG_NAME = 'As a product owner I want the release burndown to show the scope changes';

  async function longStory(api: Api) {
    const { project, sprint } = await setup(api, { activate: true, stories: 0 });
    const story = await api.readyStory(project.id, { name: LONG_NAME, effort: 5 });
    await api.planStory(project.id, story.id, sprint.id);
    const task = await api.createStoryTask(project.id, story.id);
    await api.setTaskState(project.id, task.id, 'IN_PROGRESS');
    return { project, story, task };
  }

  for (const width of [1280, 1920]) {
    test(`keeps its parts apart and in view with the details panel open at ${width}px`, async ({
      page,
      newUser,
    }) => {
      const owner = await newUser();
      const { project, story, task } = await longStory(owner.api);
      await page.setViewportSize({ width, height: 900 });
      await openAs(page, owner.api, boardUrl(project));
      await openTask(page, task);
      const lane = (part: string) => page.getByTestId(`kn-board-story-${story.uid}-${part}`);
      await expect(lane('effort')).toBeVisible();

      const scroller = (await page.getByTestId('kn-project-board-scroller').boundingBox())!;
      const boxes = await Promise.all(
        ['open', 'effort', 'state', 'remaining', 'menu'].map(async (part) => ({
          part,
          box: (await lane(part).boundingBox())!,
        })),
      );
      for (const { part, box } of boxes) {
        expect(box.x, `${part} starts in view`).toBeGreaterThanOrEqual(scroller.x - 0.5);
        expect(box.x + box.width, `${part} ends in view`).toBeLessThanOrEqual(
          scroller.x + scroller.width + 0.5,
        );
      }
      for (const [index, first] of boxes.entries()) {
        for (const second of boxes.slice(index + 1)) {
          const apart =
            first.box.x + first.box.width <= second.box.x + 0.5 ||
            second.box.x + second.box.width <= first.box.x + 0.5 ||
            first.box.y + first.box.height <= second.box.y + 0.5 ||
            second.box.y + second.box.height <= first.box.y + 0.5;
          expect(apart, `${first.part} and ${second.part} do not overlap`).toBe(true);
        }
      }
      // Mark as done stays in the menu while the lane is narrower than the board.
      await expect(lane('done')).toBeHidden();
      // Two lines at most: the name and the menu, then every figure.
      const top = (part: string) => boxes.find((item) => item.part === part)!.box.y;
      expect(Math.abs(top('remaining') - top('effort')), 'figures on one line').toBeLessThan(6);
      // The chart and print buttons stay beside the filters, not on a row of their own.
      const filters = (await page.getByTestId('kn-project-board-filters').boundingBox())!;
      const chart = (await page.getByTestId('kn-report-board-button').boundingBox())!;
      expect(chart.y).toBeLessThan(filters.y + filters.height);
      expect(chart.x).toBeGreaterThanOrEqual(filters.x + filters.width);
    });
  }

  test('keeps the figures next to the story name on an ultrawide screen', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, story } = await longStory(owner.api);
    await page.setViewportSize({ width: 3440, height: 1200 });
    await openAs(page, owner.api, boardUrl(project));
    const lane = (part: string) => page.getByTestId(`kn-board-story-${story.uid}-${part}`);
    await expect(lane('effort')).toBeVisible();

    const name = (await lane('open').boundingBox())!;
    const effort = (await lane('effort').boundingBox())!;
    expect(effort.x - (name.x + name.width)).toBeLessThan(40);
    expect(effort.x).toBeLessThan(1400);
  });

  test('shows the cut story name in a hint on keyboard focus', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, story } = await longStory(owner.api);
    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, owner.api, boardUrl(project));

    const open = page.getByTestId(`kn-board-story-${story.uid}-open`);
    await expect(open).toBeVisible();
    // Taiga shows a described hint once a Tab key comes up on the element.
    await open.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(open).toBeFocused();
    await expect(page.locator('tui-hint')).toHaveText(LONG_NAME);
  });
});

async function listSprintId(api: Api, project: TestProject): Promise<number> {
  const [release] = await api.listReleases(project.id);
  const sprints = await api.listSprints(project.id, release.id);
  return sprints[0].id;
}

test.describe('recurrent tasks', () => {
  test('the team copies the recurrent tasks of the previous sprint', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    const [first] = await owner.api.generateSprints(project.id, release.id);
    const daily = await owner.api.createSprintTask(project.id, first.id, 'RECURRENT', {
      name: uniq('daily'),
    });
    await owner.api.activateSprint(project.id, first.id);
    await owner.api.closeSprint(project.id, first.id);
    await openAs(page, owner.api, boardUrl(project));

    await expect(page.getByTestId('kn-project-board-sprint-button')).toHaveText('Sprint 2');
    await page.getByTestId('kn-board-RECURRENT-copy').click();
    await expect(page.getByText('1 recurrent tasks copied.').first()).toBeVisible();
    await expect(page.getByTestId('kn-board-cell-RECURRENT-TODO')).toContainText(daily.name);
  });
});

test.describe('hybrid cards', () => {
  test('a task with its own colour is filled with it, yellow included; an uncoloured task stays neutral', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const feature = await api.createFeature(project.id, 'Checkout');
    const story = await api.readyStory(project.id, { featureId: feature.id });
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await api.planStory(project.id, story.id, sprint.id);
    await api.activateSprint(project.id, sprint.id);
    const delivery = await api.createStoryTask(project.id, story.id, { color: '#f97316' });
    const yellow = await api.createStoryTask(project.id, story.id, { color: '#ffcc01' });
    const plain = await api.createStoryTask(project.id, story.id);
    expect(plain.color).toBeNull();
    await openAs(page, api, boardUrl(project));

    await expect(card(page, delivery)).toHaveClass(/kn-card-owned/);
    await expect(card(page, delivery)).toHaveCSS(
      'background-image',
      /linear-gradient.*249, 115, 22/,
    );
    await expect(card(page, delivery)).toHaveCSS('color', 'rgb(0, 0, 0)');
    await expect(card(page, delivery)).toHaveCSS('border-left-color', 'rgba(0, 0, 0, 0)');
    await expect(page.getByTestId(`kn-task-card-${delivery.uid}-feature`)).toHaveText('Checkout');
    await expect(card(page, yellow)).toHaveClass(/kn-card-owned/);
    await expect(card(page, yellow)).toHaveCSS('background-image', /linear-gradient.*255, 204, 1/);
    await expect(card(page, yellow)).toHaveCSS('color', 'rgb(0, 0, 0)');
    // No colour: the plain card surface, band and chip of the feature only.
    await expect(card(page, plain)).not.toHaveClass(/kn-card-owned/);
    await expect(card(page, plain)).toHaveCSS('background-image', 'none');
    await expect(card(page, plain)).toHaveCSS('border-left-color', 'rgb(59, 130, 246)');

    await openAs(page, api, `/projects/${project.id}/backlog?story=${story.id}&tab=tasks`);
    const mark = (task: TestTask) =>
      page.getByTestId(`kn-story-task-${task.uid}`).getByTestId('kn-own-color-mark');
    await expect(mark(delivery)).toHaveAttribute('aria-label', 'Color: Orange');
    await expect(mark(delivery)).toHaveCSS('background-color', 'rgb(249, 115, 22)');
    await expect(mark(yellow)).toHaveCSS('background-color', 'rgb(255, 204, 1)');
    await expect(mark(plain)).toHaveCount(0);
  });

  test('an uncoloured task shows None in its detail and gets a colour from there', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const story = await api.readyStory(project.id);
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await api.planStory(project.id, story.id, sprint.id);
    await api.activateSprint(project.id, sprint.id);
    const plain = await api.createStoryTask(project.id, story.id);
    await openAs(page, api, boardUrl(project));
    await openTask(page, plain);

    const none = page.getByTestId('kn-task-detail-color-swatch-none');
    await expect(none).toBeChecked();
    await expect(none.locator('xpath=..')).toHaveText('None');
    await expect(page.getByTestId('kn-task-detail-color-input')).toHaveCount(0);
    await page.getByTestId('kn-task-detail-color-swatch-orange').locator('xpath=..').click();
    await page.getByTestId('kn-task-detail-save-button').click();
    await expect(card(page, plain)).toHaveClass(/kn-card-owned/);
    expect((await api.getTask(project.id, plain.id)).color).toBe('#f97316');

    const other = page.getByTestId('kn-task-detail-color-other');
    await other.click();
    await page.getByTestId('kn-task-detail-color-input').fill('#123456');
    await other.click();
    await expect(other).toHaveAttribute('aria-label', 'Other color, current #123456');
    await expect(page.getByTestId('kn-task-detail-color-swatch-orange')).not.toBeChecked();
    await page.getByTestId('kn-task-detail-save-button').click();
    await expect.poll(async () => (await api.getTask(project.id, plain.id)).color).toBe('#123456');

    // The visual picker: the area and the hue slider follow the code, and change it by mouse and keyboard.
    await other.click();
    const area = page.getByTestId('kn-task-detail-color-area');
    const hue = page.getByTestId('kn-task-detail-color-hue');
    const code = page.getByTestId('kn-task-detail-color-input');
    await expect(hue).toHaveValue('210');
    await expect(area).toHaveAttribute('aria-valuetext', 'Saturation 79%, brightness 34%');
    // The dropdown lets pointer events through while it opens: wait until it has stopped moving.
    await expect(code).toBeFocused();
    await expect(async () => {
      const before = await area.boundingBox();
      await page.waitForTimeout(100);
      expect(await area.boundingBox()).toEqual(before);
    }).toPass();
    const box = (await area.boundingBox())!;
    await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 40, box.y - 40, { steps: 4 });
    await page.mouse.up();
    await expect(code).toHaveValue(/^#0080ff$/i);
    await expect(area).toHaveAttribute('aria-valuetext', 'Saturation 100%, brightness 100%');
    await expect(area).toBeFocused();
    await area.press('Shift+ArrowLeft');
    await area.press('ArrowDown');
    await expect(code).toHaveValue(/^#198bfc$/i);
    await hue.focus();
    await hue.press('Home');
    await expect(code).toHaveValue(/^#fc1919$/i);
    await other.click();
    await page.getByTestId('kn-task-detail-save-button').click();
    await expect.poll(async () => (await api.getTask(project.id, plain.id)).color).toBe('#fc1919');
  });

  test('a card shows its feature as band and chip, lights up when opened while the others go matte, and is the drag preview', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const feature = await api.createFeature(project.id, 'Checkout');
    const story = await api.readyStory(project.id, { featureId: feature.id });
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await api.planStory(project.id, story.id, sprint.id);
    await api.activateSprint(project.id, sprint.id);
    const long = await api.createStoryTask(project.id, story.id, {
      name: `${'Unbroken'.repeat(6)} ${'a long title '.repeat(3)}`.trim(),
    });
    const other = await api.createStoryTask(project.id, story.id);
    const tags = ['frontend-and-backend', 'payments-provider', 'observability', 'security', 'ux'];
    await api.createTags(project.id, tags);
    const tagged = await api.createStoryTask(project.id, story.id, { tags });
    const urgent = await api.createSprintTask(project.id, sprint.id, 'URGENT');
    await openAs(page, api, boardUrl(project));

    await expect(page.getByTestId(`kn-task-card-${long.uid}-feature`)).toHaveText('Checkout');
    await expect(card(page, long)).toHaveCSS('border-left-color', 'rgb(59, 130, 246)');
    await expect(page.getByTestId(`kn-task-card-${urgent.uid}-feature`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${urgent.uid}-urgent`)).toBeVisible();
    await expect(page.getByTestId('kn-project-board-column-TODO-count')).toHaveText('4');
    // Hostile title: clamped inside the card, nothing wider than the card.
    const overflow = await card(page, long).evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    );
    expect(overflow).toBe(0);

    // Tags that do not fit whole on their row are hidden, never cut to a few letters, and "+n"
    // counts them; with no room for one readable tag only "+n" is left.
    const tagRow = card(page, tagged).locator('kn-note-tags');
    const more = card(page, tagged).getByTestId('kn-note-tags-more');
    await expect(more).toBeVisible();
    await expect(more).toHaveCSS('font-size', '12px');
    const shown = await shownTags(tagRow);
    // The tags are outside the card's button: "+n" takes the focus itself, the focusable board
    // scroller around the cards does not show their hints.
    await expect(more).toHaveAttribute('tabindex', '0');
    await expect(more).toHaveAttribute('aria-label', /^Other tags: /);
    await expect(page.getByTestId('kn-project-board-scroller')).not.toHaveAttribute(
      'aria-describedby',
      /.+/,
    );
    await expect(more).toHaveText(`+${tags.length - shown.length}`);
    expect(shown.length).toBeLessThan(tags.length);
    for (const label of shown) {
      expect(label.size).toBe('12px');
      expectReadableTag(label, label.name);
    }

    await openTask(page, long);
    await expect(card(page, long)).toHaveClass(/selected/);
    await expect(card(page, other)).toHaveCSS('filter', 'saturate(0.2)');
    await expect(card(page, long)).toHaveCSS('filter', 'none');
    await closeTask(page);
    await expect(card(page, other)).toHaveCSS('filter', 'none');

    const from = (await card(page, other).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height - 6);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height + 40, { steps: 8 });
    const preview = page.locator('.kn-drag-preview .kn-card');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText(other.name);
    await expect(preview.getByTestId(`kn-task-card-${other.uid}-feature`)).toHaveText('Checkout');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(page.locator('.kn-drag-preview')).toHaveCount(0);
    await expect(cell(page, storyRow(story), 'TODO').locator(card(page, other))).toBeVisible();
  });
});
