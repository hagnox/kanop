// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import { Api, TestProject, dialog, expect, notification, openAs, test, uniq } from './fixtures';

const panel = (page: Page) => page.getByTestId('kn-attachments');
const clip = (page: Page, uid: number) =>
  page.getByTestId(`kn-story-row-${uid}`).getByTestId('kn-story-row-attachments');
const PDF = {
  name: 'mockup.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
};

async function openStory(page: Page, api: Api, project: TestProject, uid: number) {
  await openAs(page, api, `/projects/${project.id}/backlog`);
  await page.getByTestId('kn-project-backlog-view-sandbox').click();
  await page.getByTestId(`kn-story-row-${uid}-open`).click();
  await expect(page.getByTestId('kn-story-detail')).toBeVisible();
  await page.getByTestId('kn-story-detail-tab-attachments').click();
  await expect(panel(page).getByTestId('kn-attachments-loading')).toHaveCount(0);
}

test.describe('work item attachments', () => {
  test('a member attaches a file to a story; the card and another tab see it', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id, { name: uniq('Upload') });

    const other = await browser.newPage();
    await openStory(other, owner.api, project, story.uid);
    await expect(panel(other).getByTestId('kn-attachments-empty')).toBeVisible();

    await openStory(page, owner.api, project, story.uid);
    await panel(page).getByTestId('kn-attachments-input').setInputFiles(PDF);
    await expect(notification(page, 'mockup.pdf attached.')).toBeVisible();
    const row = panel(page).locator('tui-file').filter({ hasText: 'mockup' });
    await expect(row).toBeVisible();
    await expect(page.getByTestId('kn-story-detail-tab-attachments')).toContainText('1');
    await expect(clip(page, story.uid)).toContainText('1');

    await expect(panel(other).locator('tui-file').filter({ hasText: 'mockup' })).toBeVisible();
    await expect(clip(other, story.uid)).toContainText('1');

    const download = page.waitForEvent('download');
    await row.getByTestId('kn-attachment-download').click();
    expect((await download).suggestedFilename()).toBe('mockup.pdf');

    await row.getByTestId('kn-attachment-delete').click();
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(notification(page, 'mockup.pdf deleted.')).toBeVisible();
    await expect(panel(page).getByTestId('kn-attachments-empty')).toBeVisible();
    await expect(panel(other).getByTestId('kn-attachments-empty')).toBeVisible();
    await expect(clip(page, story.uid)).toHaveCount(0);
    await other.close();
  });

  test('a stakeholder downloads but cannot attach; a file too large is refused', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const story = await owner.api.createStory(project.id);
    await owner.api.upload(`/api/v1/projects/${project.id}/stories/${story.id}/attachments`, {
      file: PDF,
    });

    await openStory(page, stakeholder.api, project, story.uid);
    await expect(panel(page).getByTestId('kn-attachment-download')).toBeVisible();
    await expect(panel(page).getByTestId('kn-attachments-input')).toHaveCount(0);
    await expect(panel(page).getByTestId('kn-attachment-delete')).toHaveCount(0);

    const ownerPage = await browser.newPage();
    await openStory(ownerPage, owner.api, project, story.uid);
    await panel(ownerPage)
      .getByTestId('kn-attachments-input')
      .setInputFiles({
        name: 'big.zip',
        mimeType: 'application/zip',
        buffer: Buffer.alloc(4 * 1024 * 1024 + 1),
      });
    await expect(panel(ownerPage).getByTestId('kn-attachments-upload-error')).toHaveText(
      'The file is larger than 4 MB.',
    );
    await ownerPage.close();
  });

  test('a release and a sprint list their attachments in the planning details', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    const [sprint] = await owner.api.generateSprints(project.id, release.id);
    await openAs(page, owner.api, `/projects/${project.id}/planning`);

    await page.getByTestId(`kn-sprint-${sprint.id}-title`).click();
    const sprintPanel = page.getByTestId('kn-sprint-detail');
    await sprintPanel.getByTestId('kn-sprint-detail-tab-attachments').click();
    await panel(page).getByTestId('kn-attachments-input').setInputFiles(PDF);
    await expect(panel(page).locator('tui-file').filter({ hasText: 'mockup' })).toBeVisible();
    await expect(sprintPanel.getByTestId('kn-sprint-detail-tab-attachments')).toContainText('1');

    await page.getByTestId('kn-project-planning-release-name').click();
    const releasePanel = page.getByTestId('kn-release-detail');
    await releasePanel.getByTestId('kn-release-detail-tab-attachments').click();
    await expect(panel(page).getByTestId('kn-attachments-empty')).toBeVisible();
  });
});
