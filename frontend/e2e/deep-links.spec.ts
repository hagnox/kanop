// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  Page,
  TestProject,
  addDays,
  app,
  expect,
  notification,
  openAs,
  test,
  today,
  uniq,
} from './fixtures';

const boardUrl = (project: TestProject) => `/projects/${project.id}/board`;
const kanbanUrl = (project: TestProject) => `/projects/${project.id}/kanban`;
const query = (page: Page) => new URL(page.url()).searchParams;

/** A running first sprint with a story and its task, and a waiting second sprint with an urgent task. */
async function scrumBoard(api: Api) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id);
  const sprint = await api.createSprint(project.id, release.id, {
    startDate: today(),
    endDate: addDays(13),
  });
  const second = await api.createSprint(project.id, release.id, {
    startDate: addDays(14),
    endDate: addDays(27),
  });
  const story = await api.readyStory(project.id, { effort: 3 });
  await api.planStory(project.id, story.id, sprint.id);
  const task = await api.createStoryTask(project.id, story.id, { name: uniq('linked') });
  const later = await api.createSprintTask(project.id, second.id, 'URGENT', {
    name: uniq('later'),
  });
  await api.activateSprint(project.id, sprint.id);
  return { project, release, sprint, second, story, task, later };
}

test.describe('task board details in the URL', () => {
  test('opening a task or a story writes the URL, Back closes and Forward reopens', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const { project, story, task } = await scrumBoard(api);
    await openAs(page, api, boardUrl(project));

    await page.getByTestId(`kn-task-card-${task.uid}-open`).click();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await expect.poll(() => query(page).get('task')).toBe(String(task.id));
    await page.getByTestId('kn-task-detail-tab-comments').click();
    await expect.poll(() => query(page).get('tab')).toBe('comments');

    await page.goBack();
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
    await expect.poll(() => query(page).has('task')).toBe(false);
    expect(query(page).has('tab')).toBe(false);
    await page.goForward();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await expect(page.getByTestId('kn-task-detail-tab-panel-comments')).toBeVisible();

    await page.getByTestId(`kn-board-story-${story.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail-name')).toHaveText(story.name);
    await expect.poll(() => query(page).get('story')).toBe(String(story.id));
    expect(query(page).has('task')).toBe(false);
    await page.getByTestId('kn-story-detail-close-button').click();
    await expect(page.getByTestId('kn-story-detail')).toHaveCount(0);
    await expect.poll(() => query(page).has('story')).toBe(false);
    await page.goBack();
    await expect(page.getByTestId('kn-story-detail-name')).toHaveText(story.name);
  });

  test('a link opens the task on its tab in a fresh page', async ({ page, newUser }) => {
    const { api } = await newUser();
    const { project, task } = await scrumBoard(api);
    await openAs(page, api, `${boardUrl(project)}?task=${task.id}&tab=comments`);
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await expect(page.getByTestId('kn-task-detail-tab-panel-comments')).toBeVisible();
    expect(query(page).get('task')).toBe(String(task.id));
  });

  test('a link to a task of another sprint selects that sprint', async ({ page, newUser }) => {
    const { api } = await newUser();
    const { project, sprint, later } = await scrumBoard(api);
    await openAs(page, api, `${boardUrl(project)}?sprint=${sprint.id}&task=${later.id}`);
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(later.name);
    await expect(page.getByTestId('kn-project-board-sprint-button')).toHaveText('Sprint 2');
    await expect(page.getByTestId(`kn-task-card-${later.uid}`)).toBeVisible();

    await page.getByTestId('kn-task-detail-close-button').click();
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
    await page.goBack();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(later.name);
  });

  test('an unknown id, or a story outside the sprints, shows a notice and cleans the URL', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const { project } = await scrumBoard(api);
    const backlogStory = await api.readyStory(project.id);

    await openAs(page, api, `${boardUrl(project)}?task=999999&tab=comments`);
    await expect(notification(page, 'The task does not exist or was deleted.')).toBeVisible();
    await expect
      .poll(() => page.url())
      .toMatch(new RegExp(`/projects/${project.pkey}/board\\?sprint=S\\d+$`));
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);

    await page.goto(app(`${boardUrl(project)}?story=${backlogStory.id}`));
    await expect(notification(page, 'Story not found.')).toBeVisible();
    await expect
      .poll(() => page.url())
      .toMatch(new RegExp(`/projects/${project.pkey}/board\\?sprint=S\\d+$`));
    await expect(page.getByTestId('kn-story-detail')).toHaveCount(0);
  });

  test('a malformed id, or an item of another project, shows the same notice', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const { project } = await scrumBoard(api);
    const other = await api.createProject();
    const foreignStory = await api.createStory(other.id);
    const foreignTask = await api.createStoryTask(other.id, foreignStory.id);
    const board = new RegExp(`/projects/${project.pkey}/board\\?sprint=S\\d+$`);

    await openAs(page, api, `${boardUrl(project)}?task=12abc`);
    await expect(notification(page, 'The task does not exist or was deleted.')).toBeVisible();
    await expect.poll(() => page.url()).toMatch(board);

    await page.goto(app(`${boardUrl(project)}?task=${foreignTask.id}`));
    await expect(notification(page, 'The task does not exist or was deleted.')).toBeVisible();
    await expect.poll(() => page.url()).toMatch(board);
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);

    await page.goto(app(`${boardUrl(project)}?story=${foreignStory.id}`));
    await expect(notification(page, 'Story not found.')).toBeVisible();
    await expect.poll(() => page.url()).toMatch(board);
    await expect(page.getByTestId('kn-story-detail')).toHaveCount(0);
  });

  test('Back after a sprint switch reopens the task on its sprint', async ({ page, newUser }) => {
    const { api } = await newUser();
    const { project, task } = await scrumBoard(api);
    const picker = page.getByTestId('kn-project-board-sprint-button');
    await openAs(page, api, boardUrl(project));
    await page.getByTestId(`kn-task-card-${task.uid}-open`).click();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);

    await picker.click();
    await page
      .getByRole('option', { name: /Sprint 2/ })
      .first()
      .click();
    await expect(picker).toHaveText('Sprint 2');
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
    await expect.poll(() => query(page).has('task')).toBe(false);

    await page.goBack();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await expect(picker).toHaveText('Sprint 1');
    await page.goForward();
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
  });
});

test.describe('readable project URLs', () => {
  test('the board names its project, sprint and release, and follows the sprint picked', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const { project, release } = await scrumBoard(api);
    const picker = page.getByTestId('kn-project-board-sprint-button');
    await openAs(page, api, `/projects/${project.pkey}/board`);
    await expect(picker).toHaveText('Sprint 1');
    await expect(page.getByTestId('kn-project-board-release')).toHaveText(release.name);
    await expect
      .poll(() => page.url())
      .toMatch(new RegExp(`/projects/${project.pkey}/board\\?sprint=S1$`));

    await picker.click();
    await page
      .getByTestId(/^kn-project-board-sprint-option-/)
      .filter({ hasText: 'Sprint 2' })
      .click();
    await expect(picker).toHaveText('Sprint 2');
    await expect.poll(() => query(page).get('sprint')).toBe('S2');
  });

  test('a link written with ids opens the readable URL in a single step', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const { project, second } = await scrumBoard(api);
    await openAs(page, api, `/projects/${project.pkey}/backlog`);
    await expect(page.getByTestId('kn-page-crumb-project')).toBeVisible();

    await page.goto(app(`/projects/${project.id}/board?sprint=${second.id}`));
    await expect(page.getByTestId('kn-project-board-sprint-button')).toHaveText('Sprint 2');
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/board\\?sprint=S2$`));

    // The old address is replaced, not kept: Back leaves the board instead of redirecting again.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
  });

  test('a link with ids followed inside the app keeps the page it was followed from', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const docs = `/api/v1/projects/${project.id}/docs/pages`;
    const guide = await api.post<{ id: number; uid: number }>(docs, { title: 'Guide' });
    const setup = await api.post<{ id: number; uid: number }>(docs, { title: 'Setup' });
    await openAs(page, api, `/projects/${project.pkey}/docs/${guide.id}`);
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Guide');

    await page.getByTestId(`kn-doc-tree-link-${setup.uid}`).click();
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Setup');
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/docs/${setup.id}$`));

    await page.goBack();
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Guide');
  });

  test('a sprint and a story have their own address', async ({ page, newUser }) => {
    const { api } = await newUser();
    const { project, story } = await scrumBoard(api);
    await openAs(page, api, `/projects/${project.pkey}/sprints/S2`);
    await expect(page.getByTestId('kn-project-board-sprint-button')).toHaveText('Sprint 2');
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/board\\?sprint=S2$`));

    await page.goto(app(`/projects/${project.pkey}/stories/${story.uid}`));
    await expect(page.getByTestId('kn-story-detail')).toBeVisible();
    await expect(page).toHaveURL(
      new RegExp(`/projects/${project.pkey}/backlog\\?story=${story.id}$`),
    );
  });
});

test.describe('backlog details in the URL', () => {
  test('opening a story is a history entry: Back closes it, Forward reopens it', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const story = await api.createStory(project.id);
    await openAs(page, api, `/projects/${project.id}/backlog`);

    await page.getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail-name')).toHaveText(story.name);
    await expect.poll(() => query(page).get('story')).toBe(String(story.id));
    await page.getByTestId('kn-story-detail-tab-comments').click();
    await expect.poll(() => query(page).get('tab')).toBe('comments');

    await page.goBack();
    await expect(page.getByTestId('kn-story-detail')).toHaveCount(0);
    await expect.poll(() => query(page).has('story')).toBe(false);
    await page.goForward();
    await expect(page.getByTestId('kn-story-detail-name')).toHaveText(story.name);
    await expect(page.getByTestId('kn-story-detail-tab-panel-comments')).toBeVisible();
  });
});

test.describe('Kanban details in the URL', () => {
  test('a task opens inside its story from its link, and Back and Forward follow', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    const task = await api.createStoryTask(project.id, story.id, { name: uniq('kanban') });

    await openAs(page, api, `${kanbanUrl(project)}?task=${task.id}&tab=comments`);
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await expect(page.getByTestId('kn-task-detail-tab-panel-comments')).toBeVisible();

    await page.getByTestId('kn-task-detail-close-button').click();
    await expect(page.getByTestId('kn-story-detail-name')).toHaveText(story.name);
    await expect.poll(() => query(page).get('story')).toBe(String(story.id));
    expect(query(page).has('task')).toBe(false);

    await page.getByTestId('kn-story-detail-tab-tasks').click();
    await expect.poll(() => query(page).get('tab')).toBe('tasks');
    await page.getByTestId(`kn-story-task-${task.uid}-open`).click();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await expect.poll(() => query(page).get('task')).toBe(String(task.id));

    await page.goBack();
    await expect(page.getByTestId('kn-task-detail')).toHaveCount(0);
    await expect(page.getByTestId('kn-story-detail-tab-panel-tasks')).toBeVisible();
    await page.goForward();
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);

    await page.goto(app(`${kanbanUrl(project)}?task=999999`));
    await expect(notification(page, 'The task does not exist or was deleted.')).toBeVisible();
    await expect.poll(() => page.url()).toMatch(new RegExp(`/projects/${project.pkey}/kanban$`));
  });
});
