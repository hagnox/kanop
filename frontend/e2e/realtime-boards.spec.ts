// SPDX-License-Identifier: AGPL-3.0-only
import { Browser, Page } from '@playwright/test';
import { EVENT_TYPES } from '../src/app/core/events/wire';
import {
  Api,
  TestProject,
  TestSprint,
  TestTask,
  TestUser,
  addDays,
  expect,
  openAs,
  test,
  today,
} from './fixtures';

interface Seen {
  type: string;
  id: number | null;
}

declare global {
  interface Window {
    __knSeen: Seen[];
    __knNotReloaded?: boolean;
  }
}

/** Init script: notes the events of the stream the page opens, to know one has arrived. */
function noteEvents(types: readonly string[]): void {
  window.__knSeen = [];
  const Native = window.EventSource;
  window.EventSource = class extends Native {
    constructor(url: string | URL, init?: EventSourceInit) {
      super(url, init);
      for (const type of types) {
        this.addEventListener(type, (event) => {
          const data = (event as MessageEvent<string>).data;
          window.__knSeen.push({ type, id: data ? (JSON.parse(data).id ?? null) : null });
        });
      }
    }
  };
}

const seen = (page: Page, type: string, id: number) =>
  page.evaluate(
    ({ type, id }) => window.__knSeen.some((event) => event.type === type && event.id === id),
    { type, id },
  );

/** Set once the page is shown: still there at the end, the page was never reloaded. */
const markLoaded = (page: Page) => page.evaluate(() => (window.__knNotReloaded = true));
const notReloaded = (page: Page) => page.evaluate(() => window.__knNotReloaded === true);

const boardUrl = (project: TestProject) => `/projects/${project.id}/board`;
const planningUrl = (project: TestProject) => `/projects/${project.id}/planning`;
const cell = (page: Page, storyId: number, state: string) =>
  page.getByTestId(`kn-board-cell-story-${storyId}-${state}`);
const cardIn = (page: Page, storyId: number, state: string, task: TestTask) =>
  cell(page, storyId, state).getByTestId(`kn-task-card-${task.uid}`);
const sprintList = (page: Page, sprint: TestSprint) =>
  page.getByTestId(`kn-sprint-${sprint.id}-stories-list`);
const noteIn = (page: Page, sprint: TestSprint, story: { uid: number }) =>
  sprintList(page, sprint).getByTestId(`kn-plan-story-${story.uid}`);

/**
 * A running sprint with one planned story and its tasks, and an estimated story left in the
 * backlog. User B is Scrum Master: they move tasks and plan stories.
 */
async function runningSprint(a: { api: Api }, b: TestUser, taskCount = 1) {
  const api = a.api;
  const project = await api.createProject({ privateProject: true });
  await api.setRoles(project.id, b.id, ['SCRUM_MASTER']);
  const release = await api.createRelease(project.id);
  const sprint = await api.createSprint(project.id, release.id, {
    startDate: today(),
    endDate: addDays(13),
  });
  const story = await api.readyStory(project.id, { effort: 3 });
  await api.planStory(project.id, story.id, sprint.id);
  const tasks: TestTask[] = [];
  for (let i = 0; i < taskCount; i++) {
    tasks.push(await api.createStoryTask(project.id, story.id));
  }
  const waiting = await api.readyStory(project.id, { effort: 2 });
  await api.activateSprint(project.id, sprint.id);
  return { project, release, sprint, story, tasks, waiting };
}

/** A's board or planning page, noting its events. */
async function watch(page: Page, api: Api, path: string) {
  await page.context().addInitScript(noteEvents, EVENT_TYPES);
  await openAs(page, api, path);
  await markLoaded(page);
}

/** B's own browser context on the same page. */
async function otherBrowser(browser: Browser, api: Api, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAs(page, api, path);
  return { context, page };
}

test.describe('boards follow the changes of others', () => {
  test("the task board shows another member's task move, new task and planned story", async ({
    page,
    browser,
    newUser,
  }) => {
    const a = await newUser();
    const b = await newUser();
    const { project, sprint, story, tasks, waiting } = await runningSprint(a, b.user);
    const [task] = tasks;
    await watch(page, a.api, boardUrl(project));
    await expect(cardIn(page, story.id, 'TODO', task)).toBeVisible();

    const other = await otherBrowser(browser, b.api, boardUrl(project));
    try {
      await test.step('a task moved in the other browser moves here', async () => {
        const menu = other.page.getByTestId(`kn-task-card-${task.uid}-menu`);
        await menu.focus();
        await other.page.keyboard.press('Enter');
        const option = other.page.getByTestId(`kn-task-card-${task.uid}-move-IN_PROGRESS`);
        await expect(option).toBeVisible();
        await option.focus();
        await other.page.keyboard.press('Enter');
        await expect(cardIn(other.page, story.id, 'IN_PROGRESS', task)).toBeVisible();
        await expect(cardIn(page, story.id, 'IN_PROGRESS', task)).toBeVisible();
        await expect(cardIn(page, story.id, 'TODO', task)).toHaveCount(0);
      });

      await test.step('a task created by the other member appears', async () => {
        const created = await b.api.createStoryTask(project.id, story.id);
        await expect(cardIn(page, story.id, 'TODO', created)).toBeVisible();
      });

      await test.step('a story planned into the sprint gets its row', async () => {
        await b.api.planStory(project.id, waiting.id, sprint.id);
        await expect(page.getByTestId(`kn-board-row-story-${waiting.id}`)).toBeVisible();
      });

      expect(await notReloaded(page)).toBe(true);
    } finally {
      await other.context.close();
    }
  });

  test('planning shows a story another member moved between sprints', async ({ page, newUser }) => {
    const a = await newUser();
    const b = await newUser();
    const project = await a.api.createProject({ privateProject: true });
    await a.api.setRoles(project.id, b.user.id, ['SCRUM_MASTER']);
    const release = await a.api.createRelease(project.id);
    const first = await a.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const second = await a.api.createSprint(project.id, release.id, {
      startDate: addDays(14),
      endDate: addDays(27),
    });
    const story = await a.api.readyStory(project.id, { effort: 3 });
    await a.api.planStory(project.id, story.id, first.id);
    await watch(page, a.api, planningUrl(project));
    await expect(noteIn(page, first, story)).toBeVisible();
    await expect(sprintList(page, second)).toBeAttached();

    await b.api.planStory(project.id, story.id, second.id);

    await expect(noteIn(page, second, story)).toHaveCount(1);
    await expect(noteIn(page, first, story)).toHaveCount(0);
    expect(await notReloaded(page)).toBe(true);
  });

  test('a drag in progress is not disturbed by a change made elsewhere', async ({
    page,
    newUser,
  }) => {
    const a = await newUser();
    const b = await newUser();
    const { project, story, tasks } = await runningSprint(a, b.user, 2);
    const [dragged, other] = tasks;
    // The urgent and recurrent lanes above hold their "+" note: on a 720px window the story lane
    // sits at the bottom edge, where the drag would auto-scroll the page under the pointer.
    await page.setViewportSize({ width: 1280, height: 1000 });
    await watch(page, a.api, boardUrl(project));
    const source = cardIn(page, story.id, 'TODO', dragged);
    await expect(source).toBeVisible();
    await expect(cardIn(page, story.id, 'TODO', other)).toBeVisible();

    await source.scrollIntoViewIfNeeded();
    const from = (await source.boundingBox())!;
    const x = from.x + from.width / 2;
    const y = from.y + from.height - 6;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 20, { steps: 5 });
    await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
    const target = (await cell(page, story.id, 'IN_PROGRESS').boundingBox())!;
    await page.mouse.move(target.x + target.width / 2, target.y + 30, { steps: 15 });

    await b.api.setTaskState(project.id, other.id, 'IN_PROGRESS');
    await expect.poll(() => seen(page, 'task.moved', other.id)).toBe(true);
    // The change waits for the drop: the lists the CDK measured stay as they were.
    await expect(cardIn(page, story.id, 'TODO', other)).toBeVisible();
    await expect(cardIn(page, story.id, 'IN_PROGRESS', other)).toHaveCount(0);
    await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);

    const moved = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/tasks/${dragged.id}/state`) &&
        response.request().method() === 'PUT',
    );
    await page.mouse.up();
    expect((await moved).ok()).toBe(true);

    await expect(cardIn(page, story.id, 'IN_PROGRESS', dragged)).toBeVisible();
    await expect(cardIn(page, story.id, 'IN_PROGRESS', other)).toBeVisible();
    await expect(cell(page, story.id, 'TODO').locator('article')).toHaveCount(0);
    expect((await a.api.getTask(project.id, dragged.id)).state).toBe('IN_PROGRESS');
    expect(await notReloaded(page)).toBe(true);
  });

  test('the Kanban takes the order of a story ranked by another member, without a read loop', async ({
    page,
    newUser,
  }) => {
    const a = await newUser();
    const b = await newUser();
    const project = await a.api.createProject({ type: 'KANBAN' });
    await a.api.setRoles(project.id, b.user.id, ['TEAM_MEMBER']);
    const stories = [];
    for (let i = 0; i < 3; i++) {
      const story = await a.api.createStory(project.id);
      await a.api.acceptStory(project.id, story.id);
      stories.push(story);
    }
    const columns = await b.api.get<{ id: number; category: string }[]>(
      `/api/v1/projects/${project.id}/board-columns?board=KANBAN`,
    );
    const todo = columns.find((column) => column.category === 'TODO')!;
    const boardReads: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'GET' && request.url().endsWith('/kanban/stories')) {
        boardReads.push(request.url());
      }
    });
    await watch(page, a.api, `/projects/${project.id}/kanban`);
    const order = () =>
      page
        .getByTestId('kn-kanban-cell-TODO')
        .locator('li[data-testid^="kn-kanban-story-"]')
        .evaluateAll((notes) => notes.map((note) => note.getAttribute('data-testid')));
    const testIds = (uids: number[]) => uids.map((uid) => `kn-kanban-story-${uid}`);
    await expect.poll(order).toEqual(testIds(stories.map((story) => story.uid)));
    const readsBefore = boardReads.length;

    const [first, second, last] = stories;
    await b.api.put(`/api/v1/projects/${project.id}/kanban/stories/${last.id}`, {
      columnId: todo.id,
      rank: 1,
    });

    // The move renumbers the others without a visible change: a read of the board gives the order,
    // once per burst of events (its own answer sends none).
    await expect.poll(order).toEqual(testIds([last.uid, first.uid, second.uid]));
    await page.waitForTimeout(1500);
    const reads = boardReads.length - readsBefore;
    expect(reads).toBeGreaterThanOrEqual(1);
    expect(reads).toBeLessThanOrEqual(2);
    expect(await notReloaded(page)).toBe(true);
  });
});
