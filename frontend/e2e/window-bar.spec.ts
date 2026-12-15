// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  Locator,
  Page,
  TestProject,
  addDays,
  app,
  expect,
  openAs,
  test,
  today,
  uniq,
} from './fixtures';

const header = (page: Page) => page.getByTestId('kn-shell-header');

/** Creates `count` items, a few requests at a time. */
async function times(count: number, create: (index: number) => Promise<unknown>) {
  for (let start = 0; start < count; start += 6) {
    const batch = Array.from({ length: Math.min(6, count - start) }, (_, i) => create(start + i));
    await Promise.all(batch);
  }
}

/**
 * Scrolls the window to the bottom and checks that the bar sits right under the header, on top of
 * what scrolled under it (the point at its centre hits the bar, not the page) and opaque.
 */
async function expectStuckAfterScroll(page: Page, bar: Locator) {
  await expect(bar).toBeVisible();
  const scrollable = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(scrollable, 'the page is longer than the window').toBeGreaterThan(300);
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  );
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);

  const headerBox = (await header(page).boundingBox())!;
  await expect
    .poll(async () => Math.round((await bar.boundingBox())!.y - (headerBox.y + headerBox.height)))
    .toBe(0);
  const onTop = await bar.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + 4, box.top + box.height / 2);
    return !!hit && element.contains(hit);
  });
  expect(onTop, 'nothing covers the bar').toBe(true);
  const background = await bar.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background, 'opaque background').toMatch(/^rgb\(/);
}

/**
 * With the page scrolled down (`expectStuckAfterScroll`), checks that the column headers sit right
 * under the window bar, on top of the cards, and line up with `column` (the first column's body),
 * before and after the board scrolls sideways when it can.
 */
async function expectHeadStuck(
  page: Page,
  bar: Locator,
  head: Locator,
  scroller: Locator,
  title: Locator,
  column: Locator,
) {
  const barBox = (await bar.boundingBox())!;
  await expect
    .poll(async () => Math.round((await head.boundingBox())!.y - (barBox.y + barBox.height)))
    .toBe(0);
  const onTop = await head.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !!hit && element.contains(hit);
  });
  expect(onTop, 'nothing covers the column headers').toBe(true);
  const lined = async () =>
    Math.round((await title.boundingBox())!.x - (await column.boundingBox())!.x);
  expect(await lined()).toBe(0);
  const sideways = await scroller.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  });
  if (sideways > 0) {
    await expect.poll(lined).toBe(0);
    await scroller.evaluate((element) => (element.scrollLeft = 0));
  }
}

async function readyStories(api: Api, project: TestProject, count: number) {
  const stories: { id: number }[] = [];
  await times(count, async () => {
    stories.push(await api.readyStory(project.id, { name: uniq('story') }));
  });
  return stories;
}

for (const width of [1280, 768]) {
  test.describe(`window bar at ${width} px`, () => {
    test.use({ viewport: { width, height: 720 } });

    test('stays under the header while a long backlog scrolls', async ({ page, newUser }) => {
      const { api } = await newUser();
      const project = await api.createProject();
      await times(60, () => api.createStory(project.id));
      await openAs(page, api, `/projects/${project.id}/backlog`);
      await page.getByTestId('kn-project-backlog-view-sandbox').click();
      await expect(
        page.getByTestId('kn-story-list-SANDBOX').getByTestId('kn-story-row-name'),
      ).toHaveCount(60);
      await expectStuckAfterScroll(page, page.getByTestId('kn-project-backlog-bar'));

      // A note dragged up to the stuck bar scrolls the page, which the drag library alone only
      // does at the window's top edge, under the header.
      const note = (await page.getByTestId('kn-story-row-60').boundingBox())!;
      await page.mouse.move(note.x + note.width / 2, note.y + note.height / 2);
      await page.mouse.down();
      await page.mouse.move(note.x + note.width / 2, note.y + note.height / 2 - 10, { steps: 5 });
      await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
      const bar = (await page.getByTestId('kn-project-backlog-bar').boundingBox())!;
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.move(note.x + note.width / 2, bar.y + bar.height + 10, { steps: 10 });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before - 200);
      await page.keyboard.press('Escape');
      await expect(page.locator('.cdk-drag-preview')).toHaveCount(0);
    });

    test('stays under the header on Features, the task board and Kanban', async ({
      page,
      newUser,
    }) => {
      test.slow();
      const { api } = await newUser();
      const project = await api.createProject();
      await times(40, () => api.createFeature(project.id));
      await openAs(page, api, `/projects/${project.id}/features`);
      await expect(page.getByTestId('kn-project-features-title')).toContainText('(40)');
      await expectStuckAfterScroll(page, page.getByTestId('kn-project-features-bar'));

      const release = await api.createRelease(project.id);
      const sprint = await api.createSprint(project.id, release.id, {
        startDate: today(),
        endDate: addDays(13),
      });
      const planned = await readyStories(api, project, 12);
      for (const story of planned) {
        await api.planStory(project.id, story.id, sprint.id);
      }
      await api.activateSprint(project.id, sprint.id);
      await page.goto(app(`/projects/${project.id}/board`));
      await expect(
        page.getByTestId(`kn-board-cell-story-${planned.at(-1)!.id}-TODO`),
      ).toBeVisible();
      await expectStuckAfterScroll(page, page.getByTestId('kn-project-board-bar'));
      await expectHeadStuck(
        page,
        page.getByTestId('kn-project-board-bar'),
        page.getByTestId('kn-project-board-head'),
        page.getByTestId('kn-project-board-scroller'),
        page.getByTestId('kn-project-board-column-TODO'),
        page.getByTestId(`kn-board-cell-story-${planned.at(-1)!.id}-TODO`),
      );

      const kanban = await api.createProject({ type: 'KANBAN' });
      await readyStories(api, kanban, 30);
      await page.goto(app(`/projects/${kanban.id}/kanban`));
      await expect(page.getByTestId('kn-project-kanban-title-count')).toHaveText('(30)');
      await expectStuckAfterScroll(page, page.getByTestId('kn-project-kanban-bar'));
      await expectHeadStuck(
        page,
        page.getByTestId('kn-project-kanban-bar'),
        page.getByTestId('kn-project-kanban-head'),
        page.getByTestId('kn-project-kanban-board'),
        page.getByTestId('kn-project-kanban-head').getByRole('heading').first(),
        page.getByTestId('kn-project-kanban-board').locator('section').first(),
      );
    });

    test('keeps the docs tree below the top bar on a long page', async ({ page, newUser }) => {
      const { api } = await newUser();
      const project = await api.createProject();
      const body = Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1} of a long page.`).join(
        '\n\n',
      );
      const doc = await api.post<{ id: number }>(`/api/v1/projects/${project.id}/docs/pages`, {
        title: uniq('page'),
        body,
      });
      await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);
      await expect(page.getByText('Paragraph 80 of a long page.')).toBeVisible();
      await page.evaluate(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
      if (width >= 1024) {
        // No toolbar row on the docs page: the tree sticks right under the top bar.
        const tree = page.getByTestId('kn-project-docs-tree-panel');
        await expect(tree).toBeVisible();
        const headerBox = (await header(page).boundingBox())!;
        expect((await tree.boundingBox())!.y).toBeGreaterThanOrEqual(
          headerBox.y + headerBox.height,
        );
      }
    });
  });
}
