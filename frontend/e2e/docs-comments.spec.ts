// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import { expect, notification, openAs, test, uniq } from './fixtures';
import { enterWriteMode } from './doc-modes';

interface DocPage {
  id: number;
  title: string;
}

const pageUrl = (projectId: number, pageId: number) => `/projects/${projectId}/docs/${pageId}`;
const comments = (page: Page) => page.getByTestId('kn-doc-page-comments');

async function waitForThread(page: Page) {
  await expect(page.getByTestId('kn-doc-page-title')).toBeVisible();
  await expect(comments(page).getByTestId('kn-comment-thread-loading')).toHaveCount(0);
}

test.describe('docs comments', () => {
  test('a stakeholder comments a page and a team member sees it without reloading', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const sh = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    await owner.api.setRoles(project.id, sh.user.id, ['STAKEHOLDER']);
    const guide = await tm.api.post<DocPage>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Guide'),
      body: '# Release steps\n\nTag, build, deploy.',
    });

    const context = await browser.newContext();
    const teamPage = await context.newPage();
    await openAs(teamPage, tm.api, pageUrl(project.id, guide.id));
    await waitForThread(teamPage);
    await expect(comments(teamPage).getByTestId('kn-comment-thread-empty')).toBeVisible();

    await openAs(page, sh.api, pageUrl(project.id, guide.id));
    await waitForThread(page);
    await expect(page.getByTestId('kn-doc-page-edit-button')).toHaveCount(0);
    const composer = comments(page).getByTestId('kn-comment-thread-input');
    await composer.fill('Which tag format?');
    await composer.press('Control+Enter');
    await expect(notification(page, 'Comment added')).toBeVisible();
    await expect(comments(page).getByText('Which tag format?')).toBeVisible();
    await expect(composer).toBeFocused();
    // The Comment button disables itself once posted: the focus goes back to the composer.
    await composer.fill('And who signs it?');
    await comments(page).getByTestId('kn-comment-thread-submit-button').click();
    await expect(comments(page).getByText('And who signs it?')).toBeVisible();
    await expect(composer).toBeFocused();

    await expect(comments(teamPage).getByText('Which tag format?')).toBeVisible();
    await expect(comments(teamPage).getByTestId('kn-comment-thread-title')).toHaveText(
      'Comments (2)',
    );
    await context.close();
  });

  test('a reader of a public project reads the comments of a page without a composer', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const reader = await newUser();
    const project = await owner.api.createProject({ privateProject: false });
    const guide = await owner.api.post<DocPage>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Guide'),
      body: 'Read me.',
    });
    await owner.api.post(`/api/v1/projects/${project.id}/doc-pages/${guide.id}/comments`, {
      body: 'Reviewed on Monday',
    });

    await openAs(page, reader.api, pageUrl(project.id, guide.id));
    await waitForThread(page);
    await expect(comments(page).getByText('Reviewed on Monday')).toBeVisible();
    await expect(comments(page).getByTestId('kn-comment-thread-form')).toHaveCount(0);
    await expect(comments(page).getByTestId('kn-comment-thread-readonly')).toBeVisible();
  });

  test('a comment draft is covered by the unsaved changes guard of the page', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const guide = await owner.api.post<DocPage>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Guide'),
      body: 'Read me.',
    });
    const other = await owner.api.post<DocPage>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Other'),
      body: 'Elsewhere.',
    });
    await openAs(page, owner.api, pageUrl(project.id, guide.id));
    await waitForThread(page);
    await expect(comments(page).getByTestId('kn-comment-thread-title')).toHaveJSProperty(
      'tagName',
      'H4',
    );
    const composer = comments(page).getByTestId('kn-comment-thread-input');
    await composer.fill('Unsent remark');

    await page.getByTestId(`kn-doc-tree-link-${other.uid}`).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Discard changes?' });
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(composer).toHaveValue('Unsent remark');
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText(guide.title);

    await enterWriteMode(page);
    await expect(composer).toHaveValue('Unsent remark');
    await page.getByTestId('kn-doc-page-source-button').click();
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-editor')).toHaveCount(0);
    await expect(composer).toHaveValue('Unsent remark');
  });
});
