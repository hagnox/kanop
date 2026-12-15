// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs';
import { dialog, expect, openAs, test } from './fixtures';

test.describe('project settings', () => {
  test('the lifecycle actions sit in a danger zone with named confirmations', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/settings`);

    const zone = page.getByTestId('kn-project-settings-danger-zone');
    await expect(zone).toContainText('Danger zone');
    await expect(zone.getByTestId('kn-project-settings-archive-button')).toBeVisible();
    await expect(zone.getByTestId('kn-project-settings-delete-button')).toBeVisible();

    const save = await page.getByTestId('kn-project-settings-save-button').boundingBox();
    const archive = await page.getByTestId('kn-project-settings-archive-button').boundingBox();
    const form = await page.getByTestId('kn-project-settings-form').boundingBox();
    expect(save && archive && form).toBeTruthy();
    expect(archive!.height).toBeLessThanOrEqual(save!.height + 1);
    // Actions start under the fields, as on the other settings pages.
    expect(Math.abs(save!.x - form!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(archive!.x - save!.x)).toBeLessThanOrEqual(1);

    await page.getByTestId('kn-project-settings-delete-button').click();
    await expect(dialog(page).getByRole('button', { name: 'Delete project' })).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
  });

  test('a product owner downloads the project export; a team member has no export', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const po = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, po.user.id, ['PRODUCT_OWNER']);
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    await owner.api.createStory(project.id, { name: 'Exported story' });

    await openAs(page, po.api, `/projects/${project.id}/settings`);
    const card = page.getByTestId('kn-project-settings-export');
    await expect(card).toContainText('Export');
    const download = page.waitForEvent('download');
    await card.getByTestId('kn-project-settings-export-button').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`^${project.pkey}-\\d{4}-\\d{2}-\\d{2}\\.zip$`));
    const zip = readFileSync((await file.path())!);
    // A zip starts with the local file header, then the name of its first entry.
    expect(zip.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(zip.includes(Buffer.from('project.json'))).toBe(true);

    await openAs(page, member.api, `/projects/${project.id}/settings`);
    await expect(page.getByTestId('kn-project-settings-form')).toBeVisible();
    await expect(page.getByTestId('kn-project-settings-export')).toHaveCount(0);
  });

  test('each section is a page of its own, listed under Settings in the project sidebar', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, api, `/projects/${project.id}/settings`);
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/general$`));

    const sidebar = page.getByTestId('kn-project-sidebar');
    const link = (path: string) => sidebar.getByTestId(`kn-project-settings-${path}-tab`);
    await expect(link('general')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('kn-project-settings-danger-zone')).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);
    const side = await sidebar.boundingBox();
    const card = await page.getByTestId('kn-project-settings-card').boundingBox();
    expect(side!.x + side!.width).toBeLessThan(card!.x);

    await link('templates').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/templates$`));
    await expect(link('templates')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('kn-story-templates')).toBeVisible();
    await expect(page.getByTestId('kn-project-settings-card')).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/general$`));
    await expect(link('general')).toHaveAttribute('aria-current', 'page');

    await page.goto(`projects/${project.id}/settings/team`);
    await expect(page.getByTestId('kn-project-team-name')).toBeVisible();
    await expect(link('team')).toHaveAttribute('aria-current', 'page');

    await page.getByTestId('kn-project-backlog-tab').click();
    await expect(link('general')).toHaveCount(0);

    await page.goto(`projects/${project.id}/settings/unknown`);
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/general$`));
  });

  test('an archived project shows read-only settings to its owner; an admin can still edit and unarchive it', async ({
    page,
    newUser,
    adminApi,
    browser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/settings`);

    await page.getByTestId('kn-project-settings-archive-button').click();
    await dialog(page).getByRole('button', { name: 'Archive project' }).click();
    await expect(page.getByTestId('kn-project-settings-archived-notice')).toBeVisible();
    await expect(page.getByTestId('kn-project-settings-name-input')).toHaveAttribute(
      'readonly',
      '',
    );
    await expect(page.getByTestId('kn-project-settings-save-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-settings-archive-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-settings-delete-button')).toBeVisible();

    const adminPage = await browser.newPage();
    await openAs(adminPage, adminApi, `/projects/${project.id}/settings`);
    await expect(adminPage.getByTestId('kn-project-settings-archived-notice')).toContainText(
      'As an administrator you can still change it.',
    );
    await expect(adminPage.getByTestId('kn-project-settings-name-input')).toBeEnabled();
    await expect(adminPage.getByTestId('kn-project-settings-save-button')).toBeVisible();
    await adminPage.getByTestId('kn-project-settings-unarchive-button').click();
    await expect(adminPage.getByTestId('kn-project-settings-archived-notice')).toHaveCount(0);
    await expect(adminPage.getByTestId('kn-project-settings-name-input')).toBeEnabled();
    await expect(adminPage.getByTestId('kn-project-settings-save-button')).toBeVisible();
    await adminPage.close();
  });

  test('each settings page is titled like its sidebar entry, in the page and the tab', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const scrum = await api.createProject();
    const kanban = await api.createProject({ type: 'KANBAN' });
    for (const [project, section, entry] of [
      [scrum, 'general', 'General'],
      [scrum, 'templates', 'Templates'],
      [scrum, 'repositories', 'Code'],
      [scrum, 'columns', 'Board columns'],
      [kanban, 'columns', 'Kanban columns'],
    ] as const) {
      await openAs(page, api, `/projects/${project.id}/settings/${section}`);
      await expect(page.getByTestId('kn-project-settings-title')).toHaveText(entry);
      await expect(page.getByTestId('kn-project-settings-title-subtitle')).toHaveCount(
        section === 'general' ? 0 : 1,
      );
      await expect(page).toHaveTitle(new RegExp(`^${entry} · Project settings · `));
    }
  });
});
