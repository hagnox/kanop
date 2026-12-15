// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import { dialog, expect, notification, openAs, test, uniq } from './fixtures';

const ADMIN_TAGS = '/settings/admin/tags';
const tagRow = (page: Page, name: string) =>
  page.getByTestId('kn-tag-catalog-list').getByRole('listitem').filter({ hasText: name });

async function createTag(page: Page, name: string, color: string) {
  await page.getByTestId('kn-tag-catalog-new').click();
  await page.getByTestId('kn-tag-form-name-input').fill(name);
  // The radio itself is visually hidden inside its round label.
  await page.getByTestId(`kn-tag-form-color-swatch-${color}`).locator('xpath=..').click();
  await page.getByTestId('kn-tag-form-save').click();
  await expect(notification(page, name)).toBeVisible();
}

test.describe('tag catalogue', () => {
  test('an administrator creates, edits, archives and deletes a global tag', async ({
    page,
    adminApi,
  }) => {
    await openAs(page, adminApi, ADMIN_TAGS);
    const name = uniq('global');
    await createTag(page, name, 'purple');
    const row = tagRow(page, name);
    await expect(row.locator('.chip')).toHaveCSS('background-color', 'rgb(200, 140, 255)');

    const renamed = `${name}-x`;
    await row.locator('[data-testid$="-edit"]').click();
    await page.getByTestId('kn-tag-form-name-input').fill(renamed);
    await page.getByTestId('kn-tag-form-archived-switch').check();
    await page.getByTestId('kn-tag-form-save').click();
    const archived = tagRow(page, renamed);
    await expect(archived.locator('[data-testid$="-archived"]')).toBeVisible();

    await archived.locator('[data-testid$="-delete"]').click();
    await expect(dialog(page)).toContainText(/No story, task or feature/);
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(tagRow(page, renamed)).toHaveCount(0);
  });

  test('the tags page is for administrators only', async ({ page, newUser }) => {
    const user = await newUser();
    await openAs(page, user.api, '/settings');
    await expect(page.getByTestId('kn-admin-nav-tags')).toHaveCount(0);
    await expect(page.getByTestId('kn-settings-nav-tags')).toHaveCount(0);
  });

  test('a scrum master manages project tags and sees the global ones read-only', async ({
    page,
    adminApi,
    newUser,
  }) => {
    const global = uniq('shared');
    const created = await adminApi.post<{ id: number }>('/api/v1/admin/tags', {
      name: global,
      color: '#00bae8',
    });
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, `/projects/${project.id}/settings/tags`);
    await expect(page.getByTestId('kn-tag-catalog-empty')).toBeVisible();
    const globals = page.getByTestId('kn-tag-catalog-global');
    await expect(globals).toContainText(global);
    await expect(globals.getByRole('button')).toHaveCount(0);

    const name = uniq('proj');
    await createTag(page, name, 'green');
    await expect(tagRow(page, name)).toBeVisible();

    await tagRow(page, name).locator('[data-testid$="-edit"]').click();
    await page.getByTestId('kn-tag-form-archived-switch').check();
    await page.getByTestId('kn-tag-form-save').click();
    await expect(tagRow(page, name).locator('[data-testid$="-archived"]')).toBeVisible();
    await adminApi.delete(`/api/v1/admin/tags/${created.id}`);
  });

  test('deleting a tag in use says how many items lose it', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const name = uniq('used');
    await owner.api.createTags(project.id, [name]);
    const story = await owner.api.createStory(project.id);
    await owner.api.createStoryTask(project.id, story.id, { tags: [name] });
    await owner.api.createStoryTask(project.id, story.id, { tags: [name] });

    await openAs(page, owner.api, `/projects/${project.id}/settings/tags`);
    await tagRow(page, name).locator('[data-testid$="-delete"]').click();
    await expect(dialog(page)).toContainText('0 stories, 2 tasks and 0 features');
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(notification(page, name)).toBeVisible();
    await expect(page.getByTestId('kn-tag-catalog-empty')).toBeVisible();
    const task = (await owner.api.listStoryTasks(project.id, story.id))[0] as { tags: string[] };
    expect(task.tags).toEqual([]);
  });

  test('a developer has no tags page', async ({ page, newUser }) => {
    const owner = await newUser();
    const developer = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, developer.user.id, ['TEAM_MEMBER']);
    await openAs(page, developer.api, `/projects/${project.id}/settings/tags`);
    await expect(page).toHaveURL(/\/settings\/general$/);
    await expect(page.getByTestId('kn-project-settings-tags-tab')).toHaveCount(0);
  });
});

test.describe('tag picker', () => {
  test('a story takes tags from the catalogue only, shown in their colours', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await owner.api.createTags(project.id, ['checkout'], '#ff3e33');
    await owner.api.createTags(project.id, ['mobile'], '#27d285');
    const old = await owner.api.post<{ id: number }>(`/api/v1/projects/${project.id}/tags`, {
      name: 'legacy',
      color: '#78909c',
    });
    await owner.api.put(`/api/v1/projects/${project.id}/tags/${old.id}`, {
      name: 'legacy',
      color: '#78909c',
      archived: true,
    });
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, `/projects/${project.id}/backlog?story=${story.id}`);

    const field = page.getByTestId('kn-story-detail-tags-input');
    await field.click();
    const options = page.getByTestId('kn-story-detail-tags-input-options');
    // Global tags made by other specs on the shared server may be listed too.
    await expect(options.getByRole('option', { name: 'checkout' })).toBeVisible();
    await expect(options.getByRole('option', { name: 'mobile' })).toBeVisible();
    await expect(options.getByRole('option', { name: 'legacy' })).toHaveCount(0);
    await field.fill('unknown');
    await field.press('Enter');
    await expect(page.getByTestId('kn-story-detail-tags-input-chip')).toHaveCount(0);
    await field.fill('');
    await options.getByRole('option', { name: 'checkout' }).click();
    const chip = page.getByTestId('kn-story-detail-tags-input-chip');
    await expect(chip).toContainText('checkout');
    await expect(chip).toHaveCSS('background-color', 'rgb(255, 62, 51)');
    await page.keyboard.press('Escape');
    await page.getByTestId('kn-story-detail-save-button').click();

    const row = page.getByTestId(`kn-story-row-${story.uid}`);
    await expect(row.getByTestId('kn-note-tag')).toHaveText('checkout');
    await expect(row.getByTestId('kn-note-tag')).toHaveCSS('background-color', 'rgb(255, 62, 51)');
  });

  test('typing filters the tags by name in story and feature details', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await owner.api.createTags(project.id, ['apple-pay', 'api-gateway', 'mobile']);
    const story = await owner.api.createStory(project.id);
    const feature = await owner.api.createFeature(project.id);

    for (const { url, field } of [
      {
        url: `/projects/${project.id}/backlog?story=${story.id}`,
        field: 'kn-story-detail-tags-input',
      },
      {
        url: `/projects/${project.id}/features?feature=${feature.id}`,
        field: 'kn-feature-detail-tags-input',
      },
    ]) {
      await openAs(page, owner.api, url);
      const input = page.getByTestId(field);
      const options = page.getByTestId(`${field}-options`);
      // The details panel may still be sliding in: open the list until it shows.
      await expect(async () => {
        await input.click();
        await expect(options.getByRole('option', { name: 'mobile' })).toBeVisible({
          timeout: 1000,
        });
      }).toPass();
      // Nothing matches: the list says where tags are created, with a link for their manager.
      await input.fill('zzz');
      await expect(page.getByTestId(`${field}-catalog-help`)).toBeVisible();
      await expect(page.getByTestId(`${field}-catalog-link`)).toHaveAttribute(
        'href',
        `/projects/${project.pkey}/settings/tags`,
      );
      await input.fill('a');
      await expect(options.getByRole('option', { name: 'apple-pay' }), url).toBeVisible();
      await expect(options.getByRole('option', { name: 'api-gateway' })).toBeVisible();
      await input.fill('ap');
      await expect(options.getByRole('option', { name: 'apple-pay' })).toBeVisible();
      await expect(options.getByRole('option', { name: 'api-gateway' })).toBeVisible();
      await expect(options.getByRole('option', { name: 'mobile' })).toHaveCount(0);
      await input.fill('APP');
      await expect(options.getByRole('option', { name: 'apple-pay' })).toBeVisible();
      await expect(options.getByRole('option', { name: 'api-gateway' })).toHaveCount(0);
      // The arrow keys move into the filtered list, which keeps its filter.
      await input.press('ArrowDown');
      await expect(options.getByRole('option', { name: 'apple-pay' })).toBeFocused();
      await expect(options.getByRole('option', { name: 'api-gateway' })).toHaveCount(0);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(`${field}-chip`)).toContainText('apple-pay');
      // Enter with several matching tags adds none and says why.
      await input.fill('ap');
      await input.press('Enter');
      await expect(page.getByTestId(`${field}-ambiguous`)).toBeVisible();
      await expect(page.getByTestId(`${field}-ambiguous`)).toHaveText(
        'Several tags match "ap": pick one in the list.',
      );
      // Enter in the input adds the only tag a search leaves.
      await input.fill('mob');
      await expect(page.getByTestId(`${field}-ambiguous`)).toHaveCount(0);
      await input.press('Enter');
      await expect(page.getByTestId(`${field}-chip`)).toContainText(['apple-pay', 'mobile']);
      // Escape clears the search and the list leaves at once, not a second later.
      await input.fill('ap');
      await expect(options.getByRole('option', { name: 'mobile' })).toHaveCount(0);
      await input.press('Escape');
      await expect(input).toHaveValue('');
      await expect(options).toHaveCount(0, { timeout: 600 });
    }
  });

  test('search results show the tags of an item in their colours', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const name = uniq('searchable');
    await owner.api.createTags(project.id, ['backend'], '#c88cff');
    const story = await owner.api.createStory(project.id, { name });
    await owner.api.createStoryTask(project.id, story.id, { name, tags: ['backend'] });
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-global-search-input').fill(name);
    const results = page.getByTestId('kn-global-search-results');
    const tag = results
      .locator('[data-testid^="kn-global-search-result-task-"]')
      .getByTestId('kn-note-tag');
    await expect(tag).toHaveText('backend');
    await expect(tag).toHaveCSS('background-color', 'rgb(200, 140, 255)');
  });
});
