// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator, Page } from '@playwright/test';
import { expect, openAs, test } from './fixtures';

const editor = (page: Page) => page.getByTestId('kn-board-columns-KANBAN');
const box = async (locator: Locator) => (await locator.boundingBox())!;

test.describe('board column settings', () => {
  for (const width of [1280, 768]) {
    test(`the Kanban column editor reads as one table at ${width}px`, async ({ page, newUser }) => {
      await page.setViewportSize({ width, height: 900 });
      const owner = await newUser();
      const project = await owner.api.createProject({ type: 'KANBAN' });
      const testColumn = await owner.api.post<{ id: number }>(
        `/api/v1/projects/${project.id}/board-columns?board=KANBAN`,
        { name: 'Test', category: 'IN_PROGRESS', wipLimit: null },
      );
      await openAs(page, owner.api, `/projects/${project.id}/settings/columns`);
      await expect(editor(page).getByTestId('kn-board-columns-KANBAN-TODO-name')).toBeVisible();

      const row = (key: string, field: string) =>
        editor(page)
          .getByTestId(`kn-board-columns-KANBAN-${key}-${field}`)
          .locator('xpath=ancestor::tui-textfield[1]');
      for (const field of ['name', 'category', 'wip']) {
        const existing = await box(row('TODO', field));
        const added = await box(row('add', field));
        expect(Math.round(added.x)).toBe(Math.round(existing.x));
        expect(Math.round(added.width)).toBe(Math.round(existing.width));
      }

      const name = await box(row('TODO', 'name'));
      const category = await box(row('TODO', 'category'));
      const wip = await box(row('TODO', 'wip'));
      expect(Math.round(category.y)).toBe(Math.round(wip.y));
      if (width === 768) {
        expect(category.y).toBeGreaterThan(name.y + name.height - 1);
        await expect(editor(page).getByTestId('kn-board-columns-KANBAN-TODO')).toHaveCSS(
          'border-bottom-style',
          'solid',
        );
      } else {
        expect(Math.round(category.y)).toBe(Math.round(name.y));
      }

      // Blocked moves and deletes stay focusable and say why.
      const left = editor(page).getByTestId('kn-board-columns-KANBAN-IN_PROGRESS-left');
      await expect(left).toHaveAttribute('aria-disabled', 'true');
      await expect(left).toHaveAccessibleDescription(
        'Already first in its category: columns stay grouped by category.',
      );
      await expect(
        editor(page).getByTestId(`kn-board-columns-KANBAN-${testColumn.id}-right`),
      ).toHaveAccessibleDescription(/Already last in its category/);
      const remove = editor(page).getByTestId('kn-board-columns-KANBAN-DONE-delete');
      await expect(remove).toHaveAttribute('aria-disabled', 'true');
      const reason = page.locator('tui-hint').filter({
        hasText: 'Each category keeps at least one column.',
      });
      await remove.hover();
      await expect(reason).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(reason).toHaveCount(0);
      // Tabbing onto the button shows the same reason (Taiga shows it after a short pause).
      await editor(page).getByTestId('kn-board-columns-KANBAN-DONE-right').focus();
      await page.keyboard.press('Tab');
      await expect(remove).toBeFocused();
      await expect(reason).toBeVisible();
      await remove.dispatchEvent('click');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(editor(page).getByTestId('kn-board-columns-KANBAN-DONE')).toBeVisible();
    });
  }
});
