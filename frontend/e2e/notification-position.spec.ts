// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page, addDays, dialog, expect, openAs, test, today } from './fixtures';

type Box = { x: number; y: number; width: number; height: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function visibleBoxes(buttons: Locator): Promise<Box[]> {
  return buttons.evaluateAll((elements) =>
    elements
      .filter((element) => element.checkVisibility())
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map(({ x, y, width, height }) => ({ x, y, width, height })),
  );
}

const viewports = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 3440, height: 1440 },
];

test.describe('notification position', () => {
  for (const viewport of viewports) {
    test(`at ${viewport.width} px a notification covers no header action of the backlog, the board or the planning`, async ({
      page,
      newUser,
    }) => {
      const owner = await newUser();
      const member = await newUser();
      const project = await owner.api.createProject();
      const release = await owner.api.createRelease(project.id);
      const sprint = await owner.api.createSprint(project.id, release.id, {
        startDate: today(),
        endDate: addDays(13),
      });
      const story = await owner.api.readyStory(project.id, { effort: 3 });
      await owner.api.planStory(project.id, story.id, sprint.id);
      await owner.api.activateSprint(project.id, sprint.id);
      await owner.api.createSprint(project.id, release.id, {
        startDate: addDays(14),
        endDate: addDays(27),
      });
      const roles = ['SCRUM_MASTER', 'TEAM_MEMBER'];
      let current = 0;
      await owner.api.setRoles(project.id, member.user.id, [roles[current]]);
      await page.setViewportSize(viewport);

      for (const screen of ['backlog', 'board', 'planning']) {
        await openAs(page, member.api, `/projects/${project.id}/${screen}`);
        const header = page.getByTestId('kn-page-header');
        await expect(header).toBeVisible();
        const actions = page.locator('header').getByRole('button');
        await expect(actions.first()).toBeVisible();
        const before = await visibleBoxes(actions);

        // A role change made by someone else is announced on the open page.
        const alert = page.locator('tui-notification-alert');
        await expect(async () => {
          current = 1 - current;
          await owner.api.setRoles(project.id, member.user.id, [roles[current]]);
          await expect(alert.first()).toBeVisible({ timeout: 3000 });
        }).toPass();
        // Measured once Taiga's slide-in animation is over.
        await alert
          .first()
          .evaluate((element) =>
            Promise.all(element.getAnimations({ subtree: true }).map((a) => a.finished)),
          );
        const toast = (await alert.first().boundingBox())!;
        expect(toast.x).toBeGreaterThanOrEqual(0);
        expect(toast.x + toast.width).toBeLessThanOrEqual(viewport.width);
        expect(toast.y + toast.height).toBeLessThanOrEqual(viewport.height);
        const after = await visibleBoxes(actions);
        for (const box of [...before, ...after]) {
          expect(overlaps(toast, box), `${screen}: ${JSON.stringify(box)}`).toBe(false);
        }
        await closeWithKeyboard(page, alert);
      }
    });
  }

  for (const viewport of viewports.slice(0, 3)) {
    test(`at ${viewport.width} px a notification shown over a dialog goes to the top, away from its buttons`, async ({
      page,
      newUser,
    }) => {
      const owner = await newUser();
      const member = await newUser();
      const project = await owner.api.createProject();
      await owner.api.setRoles(project.id, member.user.id, ['PRODUCT_OWNER']);
      await page.setViewportSize(viewport);
      await openAs(page, member.api, `/projects/${project.id}/backlog`);
      await page.getByTestId('kn-project-backlog-create-story-button').click();
      await expect(dialog(page)).toBeVisible();

      const alert = page.locator('tui-notification-alert');
      const roles = [['SCRUM_MASTER', 'PRODUCT_OWNER'], ['PRODUCT_OWNER']];
      let current = 0;
      await expect(async () => {
        current = 1 - current;
        await owner.api.setRoles(project.id, member.user.id, roles[current]);
        await expect(alert.first()).toBeVisible({ timeout: 3000 });
      }).toPass();
      const box = (await alert.first().boundingBox())!;
      expect(box.y + box.height).toBeLessThan(viewport.height / 2);
    });
  }
});

async function closeWithKeyboard(page: Page, alert: Locator): Promise<void> {
  const shown = await alert.count();
  const close = alert.first().getByRole('button');
  await close.focus();
  await expect(close).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(alert).toHaveCount(shown - 1);
}
