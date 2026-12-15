// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, addDays, expect, openAs, test, today } from './fixtures';

type Box = { x: number; y: number; width: number; height: number };

const box = async (locator: Locator): Promise<Box> => (await locator.boundingBox())!;

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

test.describe('card corners', () => {
  for (const width of [1280, 3440]) {
    test(`the planning card's "…" leaves the type icon visible at ${width} px`, async ({
      page,
      newUser,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const { api } = await newUser();
      const project = await api.createProject();
      const release = await api.createRelease(project.id);
      await api.createSprint(project.id, release.id, { startDate: today(), endDate: addDays(13) });
      const story = await api.readyStory(project.id);
      await openAs(page, api, `/projects/${project.id}/planning`);

      const note = page.getByTestId(`kn-plan-story-${story.uid}-open`);
      await note.hover();
      const menu = page.getByTestId(`kn-plan-story-${story.uid}-menu`);
      await expect(menu).toBeVisible();
      await expect(menu).toHaveCSS('opacity', '1');
      const type = page.getByTestId(`kn-plan-story-${story.uid}-type`);
      expect(overlaps(await box(menu), await box(type))).toBe(false);
      expect(inside(await box(menu), await box(note))).toBe(true);
    });
  }

  for (const scheme of ['light', 'dark'] as const) {
    test(`the urgent flag stays inside the task card (${scheme})`, async ({ page, newUser }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const { api } = await newUser();
      const project = await api.createProject();
      const release = await api.createRelease(project.id);
      const sprint = await api.createSprint(project.id, release.id, {
        startDate: today(),
        endDate: addDays(13),
      });
      await api.activateSprint(project.id, sprint.id);
      const task = await api.createSprintTask(project.id, sprint.id, 'URGENT');
      await openAs(page, api, `/projects/${project.id}/board?sprint=${sprint.id}`);

      const card = page.getByTestId(`kn-task-card-${task.uid}`);
      const flag = page.getByTestId(`kn-task-card-${task.uid}-urgent`);
      await expect(flag).toBeVisible();
      expect(inside(await box(flag), await box(card))).toBe(true);
      await card.hover();
      const menu = page.getByTestId(`kn-task-card-${task.uid}-menu`);
      expect(overlaps(await box(menu), await box(flag))).toBe(false);
    });
  }
});
