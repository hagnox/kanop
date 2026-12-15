// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  addDays,
  chooseUserMenuEntry,
  dialog,
  expect,
  openAs,
  test,
  today,
  uniq,
} from './fixtures';

async function runningSprint(api: Api) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id);
  const sprint = await api.createSprint(project.id, release.id, {
    startDate: today(),
    endDate: addDays(13),
  });
  const story = await api.readyStory(project.id, { effort: 3 });
  await api.planStory(project.id, story.id, sprint.id);
  await api.activateSprint(project.id, sprint.id);
  return { project, sprint, story };
}

test.describe('task actions', () => {
  test('the card menu takes, copies, blocks and deletes a task', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, story } = await runningSprint(owner.api);
    const name = uniq('write');
    const task = await owner.api.createStoryTask(project.id, story.id, { name });
    await openAs(page, owner.api, `/projects/${project.id}/board`);
    const pick = async (uid: number, command: string) => {
      await page.getByTestId(`kn-task-card-${uid}-menu`).click();
      await page.getByTestId(`kn-task-card-${uid}-${command}`).click();
    };

    await page.getByTestId(`kn-task-card-${task.uid}-menu`).click();
    for (const command of ['take', 'copy', 'turnIntoStory', 'toggleBlocked', 'remove']) {
      await expect(page.getByTestId(`kn-task-card-${task.uid}-${command}`)).toBeVisible();
    }
    await page.getByTestId(`kn-task-card-${task.uid}-take`).click();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-responsible`)).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).responsible?.id).toBe(owner.user.id);

    await pick(task.uid, 'copy');
    await expect(page.getByText(/Task [A-Z]+-T\d+ added to do\./)).toBeVisible();
    const tasks = await owner.api.listStoryTasks(project.id, story.id);
    const copy = tasks.find((item) => item.id !== task.id)!;
    expect(copy.name).toBe(name);
    await expect(page.getByText(`Task ${project.pkey}-T${copy.uid} added to do.`)).toBeVisible();
    await expect(page.getByTestId(`kn-task-card-${copy.uid}`)).toBeVisible();

    await pick(task.uid, 'toggleBlocked');
    await expect(page.getByTestId(`kn-task-card-${task.uid}-blocked`)).toBeVisible();
    expect((await owner.api.getTask(project.id, task.id)).blocked).toBe(true);

    await pick(task.uid, 'remove');
    await expect(dialog(page)).toContainText(`Delete task ${project.pkey}‑T${task.uid}?`);
    await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByTestId(`kn-task-card-${task.uid}`)).toHaveCount(0);
    const gone = await owner.api.send('GET', `/api/v1/projects/${project.id}/tasks/${task.id}`);
    expect(gone.status()).toBe(404);
  });

  test('the panel keeps Take and Block as buttons and turns a task into a linked story', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, story } = await runningSprint(owner.api);
    const name = uniq('spike');
    const task = await owner.api.createStoryTask(project.id, story.id, { name });
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    await page.getByTestId(`kn-task-card-${task.uid}-open`).click();
    await expect(page.getByTestId('kn-task-detail-take-button')).toBeVisible();
    await expect(page.getByTestId('kn-task-detail-block-button')).toBeVisible();
    await page.getByTestId('kn-task-detail-more-button').click();
    await expect(page.getByTestId('kn-task-detail-copy-button')).toBeVisible();
    await expect(page.getByTestId('kn-task-detail-delete-button')).toBeVisible();
    await page.getByTestId('kn-task-detail-turn-story-button').click();
    await expect(dialog(page)).toContainText(
      `Turn task ${project.pkey}‑T${task.uid} into a story?`,
    );
    await dialog(page).getByRole('button', { name: 'Turn into story', exact: true }).click();
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${task.uid}`)).toHaveCount(0);

    const created = (await owner.api.listStories(project.id, 'SANDBOX')).find(
      (item) => item.name === name,
    )!;
    const reference = `${project.pkey}-${created.uid}`;
    await expect(page.getByText(`Story ${reference} created in the sandbox.`)).toBeVisible();
    // The link stands out from the message, and the toast keeps a gap to the window edge.
    const link = page.getByTestId('kn-link-toast-link');
    const weights = await link.evaluate((element) => [
      Number(getComputedStyle(element).fontWeight),
      Number(getComputedStyle(element.parentElement!).fontWeight),
    ]);
    expect(weights[0]).toBeGreaterThan(weights[1]);
    const toast = page.locator('tui-notification-alert', { has: link });
    const width = page.viewportSize()!.width;
    await expect
      .poll(async () => {
        const box = (await toast.boundingBox())!;
        return width - (box.x + box.width);
      })
      .toBeGreaterThanOrEqual(12);
    await page.getByTestId('kn-link-toast-link').click();
    await expect(page).toHaveURL(new RegExp(`/backlog\\?story=${created.id}$`));
    await expect(page.getByTestId('kn-link-toast-link')).toHaveCount(0);
  });
});

test.describe('moving a task to another story', () => {
  test('the card menu moves a task under a story that is not planned yet', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, story } = await runningSprint(owner.api);
    const later = await owner.api.readyStory(project.id, { effort: 2, name: uniq('later') });
    const task = await owner.api.createStoryTask(project.id, story.id, {
      name: uniq('split'),
      notes: 'Keep the session cookie',
    });
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    await page.getByTestId(`kn-task-card-${task.uid}-menu`).click();
    await page.getByTestId(`kn-task-card-${task.uid}-moveToStory`).click();
    await expect(dialog(page)).toContainText(`Move task ${project.pkey}‑T${task.uid}`);
    await expect(page.getByTestId('kn-story-pick-task')).toContainText(
      `Now under ${project.pkey}-${story.uid} ${story.name}`,
    );
    const submit = page.getByTestId('kn-story-pick-submit-button');
    await expect(submit).toBeDisabled();
    await page.getByTestId('kn-story-pick-input').fill('no such story');
    await expect(page.getByText('No story matches “no such story”')).toBeVisible();
    await page.getByTestId('kn-story-pick-input').fill(later.name.slice(0, 8));
    // The task's own story is not offered.
    await expect(page.getByTestId(`kn-story-pick-option-${later.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-story-pick-option-${story.uid}`)).toHaveCount(0);
    await page.getByTestId(`kn-story-pick-option-${later.uid}`).click();
    await submit.click();

    await expect(
      page.getByText(`Task ${project.pkey}-T${task.uid} moved to ${project.pkey}-${later.uid}.`),
    ).toBeVisible();
    await expect(page.getByTestId(`kn-task-card-${task.uid}`)).toHaveCount(0);
    const moved = await owner.api.getTask(project.id, task.id);
    expect(moved.storyId).toBe(later.id);
    expect(moved.notes).toBe('Keep the session cookie');
  });

  test('in a Kanban project the story picker lists the board, then the sandbox', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id, { name: uniq('current') });
    await api.acceptStory(project.id, story.id);
    const board = await api.createStory(project.id, { name: uniq('board') });
    await api.acceptStory(project.id, board.id);
    const sandbox = await api.createStory(project.id, { name: uniq('sandbox') });
    const task = await api.createStoryTask(project.id, story.id, { name: uniq('kanban') });
    await openAs(page, api, `/projects/${project.id}/kanban?task=${task.id}`);

    await page.getByTestId('kn-task-detail-more-button').click();
    await page.getByTestId('kn-task-detail-move-story-button').click();
    await page.getByTestId('kn-story-pick-input').click();
    const groups = page.locator('tui-opt-group');
    await expect(groups).toHaveCount(2);
    await expect(groups.nth(0)).toHaveAttribute('data-label', 'Board');
    await expect(groups.nth(0).getByTestId(`kn-story-pick-option-${board.uid}`)).toBeVisible();
    await expect(groups.nth(1)).toHaveAttribute('data-label', 'Sandbox');
    await expect(groups.nth(1).getByTestId(`kn-story-pick-option-${sandbox.uid}`)).toBeVisible();
  });

  test('a move in the sprint keeps the card and its focus; a move out closes the panel', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprint, story } = await runningSprint(owner.api);
    const other = await owner.api.readyStory(project.id, { effort: 1, name: uniq('other') });
    await owner.api.planStory(project.id, other.id, sprint.id);
    const backlog = await owner.api.readyStory(project.id, { effort: 1, name: uniq('backlog') });
    const task = await owner.api.createStoryTask(project.id, story.id, { name: uniq('wire') });
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    // From the keyboard: the menu, its entry, the picker.
    await page.getByTestId(`kn-task-card-${task.uid}-menu`).focus();
    await page.keyboard.press('Enter');
    await page.getByTestId(`kn-task-card-${task.uid}-moveToStory`).focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('kn-story-pick-input').fill(other.name);
    await page.getByTestId(`kn-story-pick-option-${other.uid}`).click();
    await page.getByTestId('kn-story-pick-submit-button').click();
    await expect
      .poll(async () => (await owner.api.getTask(project.id, task.id)).storyId)
      .toBe(other.id);
    await expect(page.getByTestId(`kn-task-card-${task.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-menu`)).toBeFocused();

    await page.getByTestId(`kn-task-card-${task.uid}-open`).click();
    // A cancelled picker gives the focus back to the panel's menu button.
    await page.getByTestId('kn-task-detail-more-button').click();
    await page.getByTestId('kn-task-detail-move-story-button').click();
    await page.getByTestId('kn-story-pick-cancel-button').click();
    await expect(page.getByTestId('kn-task-detail-more-button')).toBeFocused();
    await page.getByTestId('kn-task-detail-more-button').click();
    await page.getByTestId('kn-task-detail-move-story-button').click();
    await page.getByTestId('kn-story-pick-input').fill(backlog.name);
    await page.getByTestId(`kn-story-pick-option-${backlog.uid}`).click();
    await page.getByTestId('kn-story-pick-submit-button').click();
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
    await expect(page.getByTestId(`kn-task-card-${task.uid}`)).toHaveCount(0);
    await expect(page).not.toHaveURL(/task=/);
    // Its row has no other card: the focus goes to the row's story, not to the page.
    await expect(page.getByTestId(`kn-board-story-${other.uid}-open`)).toBeFocused();
  });
});

test.describe('story picker on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('keeps long story names inside the list', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, story } = await runningSprint(owner.api);
    const name = `${uniq('long')} pay an invoice by card from the customer self-service portal`;
    const later = await owner.api.readyStory(project.id, { effort: 2, name });
    const task = await owner.api.createStoryTask(project.id, story.id, { name: uniq('fix') });
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    await page.getByTestId(`kn-task-card-${task.uid}-menu`).click();
    await page.getByTestId(`kn-task-card-${task.uid}-moveToStory`).click();
    await page.getByTestId('kn-story-pick-input').click();
    const option = page.getByTestId(`kn-story-pick-option-${later.uid}`);
    await expect(option).toBeVisible();
    const box = (await option.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    const text = option.locator('.option');
    expect(await text.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
  });
});

test.describe('task card menu on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('opens the menu in a dialog that shows every action and the move lists in its place', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprint, story } = await runningSprint(owner.api);
    for (let index = 0; index < 4; index++) {
      const other = await owner.api.readyStory(project.id, { effort: 1 });
      await owner.api.planStory(project.id, other.id, sprint.id);
    }
    const task = await owner.api.createStoryTask(project.id, story.id, { name: uniq('fix') });
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    const menu = page.getByTestId(`kn-task-card-${task.uid}-menu`);
    await menu.scrollIntoViewIfNeeded();
    const target = (await menu.boundingBox())!;
    expect(target.width).toBeGreaterThanOrEqual(44);
    expect(target.height).toBeGreaterThanOrEqual(44);
    await menu.hover();
    await expect(page.locator('tui-hint')).toHaveText('More actions');

    await menu.click();
    const remove = page.getByTestId(`kn-task-card-${task.uid}-remove`);
    await expect(remove).toBeInViewport({ ratio: 1 });
    const scrolled = await page
      .locator('tui-dialog')
      .evaluate((dialog) =>
        [dialog, ...dialog.querySelectorAll('*')].some(
          (element) => element.scrollHeight > element.clientHeight + 1,
        ),
      );
    expect(scrolled).toBe(false);
    await expect(page.getByTestId(`kn-task-card-${task.uid}-move-DONE`)).toHaveCount(0);

    await page.getByTestId(`kn-task-card-${task.uid}-columns`).click();
    await expect(page.getByTestId(`kn-task-card-${task.uid}-back`)).toBeFocused();
    await expect(remove).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(`kn-task-card-${task.uid}-columns`)).toBeFocused();
    await expect(remove).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('tui-dialog')).toHaveCount(0);

    await menu.click();
    await page.getByTestId(`kn-task-card-${task.uid}-columns`).click();
    await page.getByTestId(`kn-task-card-${task.uid}-move-DONE`).click();
    await expect
      .poll(async () => (await owner.api.getTask(project.id, task.id)).state)
      .toBe('DONE');
  });
});

test.describe('my tasks', () => {
  test('lists my open tasks by project and sorts the running sprint for a daily meeting', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, story } = await runningSprint(owner.api);
    const doing = await owner.api.createStoryTask(project.id, story.id, { name: uniq('doing') });
    await owner.api.takeTask(project.id, doing.id);
    await owner.api.setTaskState(project.id, doing.id, 'IN_PROGRESS');
    const next = await owner.api.createStoryTask(project.id, story.id, { name: uniq('next') });
    await owner.api.takeTask(project.id, next.id);
    const free = await owner.api.createStoryTask(project.id, story.id, { name: uniq('free') });
    await openAs(page, owner.api, '/');

    await chooseUserMenuEntry(page, 'my-tasks');
    await expect(page).toHaveURL(/\/my-tasks$/);
    const group = page.getByTestId(`kn-my-tasks-project-${project.pkey}`);
    await expect(group).toContainText(project.name);
    await expect(group.getByTestId(`kn-my-tasks-task-${doing.id}`)).toBeVisible();
    await expect(group.getByTestId(`kn-my-tasks-task-${next.id}`)).toBeVisible();
    await expect(group.getByTestId(`kn-my-tasks-task-${free.id}`)).toHaveCount(0);

    await page.getByTestId('kn-my-tasks-daily-tab').click();
    await expect(page.getByTestId('kn-my-tasks-daily-project')).toHaveValue(
      `${project.pkey} · ${project.name}`,
    );
    await expect(page.getByTestId('kn-my-tasks-daily-inProgress')).toContainText(doing.name);
    await expect(page.getByTestId('kn-my-tasks-daily-todo')).toContainText(next.name);
    await expect(page.getByTestId('kn-my-tasks-daily-blocked')).toContainText('None');

    await page.getByTestId(`kn-my-tasks-task-${doing.id}-open`).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/board\\?task=${doing.id}&`));
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(doing.name);
  });
});
