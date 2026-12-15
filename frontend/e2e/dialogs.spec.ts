// SPDX-License-Identifier: AGPL-3.0-only
import { dialog, expect, openAs, test } from './fixtures';

test.describe('form dialogs', () => {
  test('a dirty dialog asks before discarding, a clean one closes right away', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, `/projects/${project.id}/features`);
    const create = page.getByTestId('kn-project-features-create-button');
    const name = page.getByTestId('kn-feature-dialog-name-input');
    const featureDialog = dialog(page).filter({ has: name });
    const confirm = dialog(page).filter({ hasText: 'Discard changes?' });

    await create.click();
    await expect(featureDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);

    await create.click();
    await name.fill('Unsaved feature');
    await name.press('Escape');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(featureDialog).toBeVisible();
    await expect(name).toHaveValue('Unsaved feature');

    await name.press('Escape');
    await confirm.getByRole('button', { name: 'Discard' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByTestId('kn-feature-list-empty')).toBeVisible();
  });

  test('on a phone the New project dialog takes the screen width and cuts no label', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    await page.setViewportSize({ width: 375, height: 812 });
    await openAs(page, owner.api, '/projects');

    await page.getByTestId('kn-projects-create-button').click();
    const form = dialog(page);
    await expect(form).toContainText('New project');
    const box = (await form.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(375 - 32);
    const cut = await form
      .locator('label')
      .evaluateAll((labels) =>
        labels.filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent?.trim()),
      );
    expect(cut).toEqual([]);
  });

  test('Tab and Shift+Tab stay inside the discard dialog', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, `/projects/${project.id}/features`);
    const name = page.getByTestId('kn-feature-dialog-name-input');
    const confirm = dialog(page).filter({ hasText: 'Discard changes?' });

    await page.getByTestId('kn-project-features-create-button').click();
    await name.fill('Unsaved feature');
    await name.press('Escape');
    const keep = confirm.getByRole('button', { name: 'Keep editing' });
    const discard = confirm.getByRole('button', { name: 'Discard' });
    const close = confirm.getByRole('button', { name: 'Close' });
    await expect(keep).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(discard).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(keep).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(discard).toBeFocused();
  });
});
