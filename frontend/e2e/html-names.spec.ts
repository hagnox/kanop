// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import { dialog, expect, openAs, test, uniq } from './fixtures';

/** Markup a Taiga label, hint or notification would render if a typed name reached it as HTML. */
const injected = (page: Page) => page.locator('tui-root b, tui-root img[src="x"]');

const menuAction = async (page: Page, testId: string) => {
  await page.getByTestId('kn-story-detail').getByTestId('kn-story-detail-actions-menu').click();
  await page.getByTestId(testId).click();
  await expect(page.getByTestId(testId)).toHaveCount(0);
};

test.describe('names typed with HTML', () => {
  test('a name holding HTML shows as typed in notifications and in a confirmation title', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const name = `${uniq('html')} <b>bold</b><img src="x">`;
    const story = await owner.api.createStory(project.id, { name });
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId(`kn-story-row-${story.uid}-open`).click();

    await menuAction(page, 'kn-story-detail-copy-button');
    await expect(page.getByText(`Story copied as ${name}_1.`).first()).toBeVisible();
    await expect(injected(page)).toHaveCount(0);

    await menuAction(page, 'kn-story-detail-turn-feature-button');
    await dialog(page).getByRole('button', { name: 'Turn into feature' }).click();
    await expect(page.getByText(`Feature ${name} created.`).first()).toBeVisible();
    await expect(injected(page)).toHaveCount(0);

    await page.getByTestId('kn-project-features-tab').click();
    const note = page.getByTestId('kn-feature-list').getByRole('listitem').first();
    await expect(note.getByTestId('kn-feature-row-name')).toHaveText(name);
    await note.getByRole('button', { name }).click();
    await page.getByTestId('kn-feature-detail-delete-button').click();
    await expect(dialog(page).getByRole('heading')).toHaveText(`Delete feature ${name}?`);
    await expect(injected(page)).toHaveCount(0);
  });
});
