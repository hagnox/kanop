// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page, expect, openAs, test } from './fixtures';

const center = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function grab(page: Page, card: Locator) {
  const { x, y } = await center(card);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 5 });
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
}

test.describe('Kanban drag', () => {
  test('a story dragged to another column moves there; outside the cells the drop is refused', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    await openAs(page, api, `/projects/${project.id}/kanban`);
    const todo = page.getByTestId('kn-kanban-cell-TODO');
    const doing = page.getByTestId('kn-kanban-cell-IN_PROGRESS');
    const card = (cell: Locator) => cell.getByTestId(`kn-kanban-story-${story.uid}`);
    await expect(card(todo)).toBeVisible();

    await grab(page, card(todo));
    const header = await center(page.getByTestId('kn-kanban-column-IN_PROGRESS-name'));
    await page.mouse.move(header.x, header.y, { steps: 10 });
    await expect(page.locator('.kn-drag-blocker')).toBeVisible();
    const target = await center(doing);
    await page.mouse.move(target.x, target.y, { steps: 10 });
    await expect(page.locator('.kn-drag-blocker')).toBeHidden();
    const moved = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' && response.url().includes('/kanban/stories/'),
    );
    await page.mouse.up();

    expect((await moved).ok()).toBe(true);
    await expect(card(doing)).toBeVisible();
    await page.reload();
    await expect(card(page.getByTestId('kn-kanban-cell-IN_PROGRESS'))).toBeVisible();

    await grab(page, card(page.getByTestId('kn-kanban-cell-IN_PROGRESS')));
    await page.mouse.move(header.x, header.y, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByText('Drop cancelled').first()).toBeVisible();
    await expect(page.locator('.kn-drag-blocker')).toHaveCount(0);
    await expect(card(page.getByTestId('kn-kanban-cell-IN_PROGRESS'))).toBeVisible();
  });

  test('dragging a card or from a column title selects no text', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    await openAs(page, api, `/projects/${project.id}/kanban`);
    const selection = () => page.evaluate(() => window.getSelection()?.toString() ?? '');
    const title = await center(page.getByTestId('kn-kanban-column-TODO-name'));
    const done = await center(page.getByTestId('kn-kanban-cell-DONE'));

    await page.mouse.move(title.x, title.y);
    await page.mouse.down();
    await page.mouse.move(done.x, done.y, { steps: 10 });
    await page.mouse.up();
    expect(await selection()).toBe('');

    await grab(page, page.getByTestId(`kn-kanban-story-${story.uid}`));
    await page.mouse.move(done.x, title.y, { steps: 10 });
    expect(await selection()).toBe('');
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });
});

for (const { name, width, place } of [
  { name: 'a card half under the top bar', width: 375, place: 'under-bar' },
  { name: 'the last card with the page scrolled to its end', width: 1280, place: 'page-end' },
] as const) {
  test(`grabbing ${name} does not scroll the page`, async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const stories = [];
    for (let index = 0; index < 10; index++) {
      const story = await api.createStory(project.id);
      await api.acceptStory(project.id, story.id);
      stories.push(story);
    }
    await page.setViewportSize({ width, height: 800 });
    await openAs(page, api, `/projects/${project.id}/kanban`);
    const card = page.getByTestId(`kn-kanban-story-${stories[place === 'under-bar' ? 4 : 9].uid}`);
    await expect(card).toBeVisible();
    if (place === 'under-bar') {
      const header = (await page.getByTestId('kn-shell-header').boundingBox())!;
      const top = await card.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      await page.evaluate((y) => window.scrollTo(0, y), top - header.height + 40);
      await expect
        .poll(() => card.evaluate((el) => el.getBoundingClientRect().top))
        .toBeLessThan(header.height);
    } else {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    }
    const before = await page.evaluate(() => window.scrollY);

    const box = (await card.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 16);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height - 16, { steps: 5 });
    await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
    // The page must stay put while the card is held still, not just at the first frame.
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await page.mouse.up();
  });
}

test.describe('Kanban cards and columns', () => {
  test('grey columns show an uppercase title, the count and a check on the done one; cards show their feature', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const feature = await api.createFeature(project.id, 'Onboarding');
    const story = await api.createStory(project.id, { featureId: feature.id });
    await api.acceptStory(project.id, story.id);
    const plain = await api.createStory(project.id);
    await api.acceptStory(project.id, plain.id);
    await openAs(page, api, `/projects/${project.id}/kanban`);

    const title = page.getByTestId('kn-kanban-column-TODO-name');
    await expect(title).toHaveCSS('text-transform', 'uppercase');
    await expect(page.getByTestId('kn-kanban-column-TODO-count')).toHaveText('2');
    await expect(page.getByTestId('kn-kanban-column-DONE-done')).toBeVisible();
    await expect(page.getByTestId('kn-kanban-column-TODO-done')).toHaveCount(0);
    await expect(page.getByTestId(`kn-kanban-story-${story.uid}-feature`)).toHaveText('Onboarding');
    await expect(page.getByTestId(`kn-kanban-story-${plain.uid}-feature`)).toHaveCount(0);

    await page.getByTestId(`kn-kanban-story-${story.uid}-open`).click();
    const note = (uid: number) =>
      page.locator(`[data-testid="kn-kanban-story-${uid}"] kn-story-note`);
    await expect(note(story.uid)).toHaveClass(/selected/);
    await expect(note(plain.uid)).toHaveCSS('filter', 'saturate(0.2)');
  });

  test('cards fill their column and the header creates a story', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, api, `/projects/${project.id}/kanban`);

    const cell = (await page.getByTestId('kn-kanban-cell-TODO').boundingBox())!;
    const card = (await page
      .locator(`[data-testid="kn-kanban-story-${story.uid}"] kn-story-note`)
      .boundingBox())!;
    // The cell padding on each side, nothing more.
    expect(cell.width - card.width).toBeLessThanOrEqual(16);

    await page.getByTestId('kn-project-kanban-create-story-button').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
});
