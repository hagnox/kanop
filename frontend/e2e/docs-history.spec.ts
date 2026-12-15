// SPDX-License-Identifier: AGPL-3.0-only
import { Api, dialog, expect, notification, openAs, pickOption, test, uniq } from './fixtures';

interface DocPage {
  id: number;
  title: string;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;
const historyUrl = (projectId: number, pageId: number) =>
  `/projects/${projectId}/docs/${pageId}/history`;

async function save(api: Api, projectId: number, page: DocPage, title: string, body: string) {
  return api.put<DocPage>(`${pages(projectId)}/${page.id}`, {
    title,
    body,
    baseVersion: page.version,
  });
}

test.describe('docs history', () => {
  test('a team member compares two versions and restores the first one', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const title = uniq('Release notes');
    const first = await tm.api.post<DocPage>(pages(project.id), {
      title,
      body: '# Release\n\nShips on Monday.',
    });
    const second = await save(tm.api, project.id, first, title, '# Release\n\nShips on Friday.');
    await save(
      owner.api,
      project.id,
      second,
      `${title} v2`,
      '# Release\n\nShips on Friday.\n\nQA signed.',
    );

    await openAs(page, tm.api, `/projects/${project.id}/docs/${first.id}`);
    await page.getByTestId('kn-doc-page-history-link').click();
    await expect(page).toHaveURL(new RegExp(`/docs/${first.id}/history$`));
    const versions = page.getByTestId('kn-doc-history-versions').getByRole('listitem');
    await expect(versions).toHaveCount(3);
    await expect(versions.first()).toContainText('Version 3');
    await expect(versions.first()).toContainText('Current');
    await expect(versions.first()).toContainText(owner.user.firstName);
    await expect(page.getByTestId('kn-doc-history-restore-button')).toHaveCount(0);

    await page.getByTestId('kn-doc-history-version-1').click();
    await expect(page.getByTestId('kn-doc-history-body')).toContainText('Ships on Monday.');

    await page.getByTestId('kn-doc-history-view-changes').click();
    const diff = page.getByTestId('kn-doc-history-diff');
    await expect(diff.getByTestId('kn-doc-diff-line-removed')).toHaveText(/Ships on Monday\./);
    await expect(diff.getByTestId('kn-doc-diff-line-added')).toHaveText(/Ships on Friday\./);
    await expect(diff.getByTestId('kn-doc-diff-title')).toHaveCount(0);

    await pickOption(page, 'kn-doc-history-compare', 'Version 3');
    await expect(page).toHaveURL(/compare=3/);
    await expect(diff.getByTestId('kn-doc-diff-title')).toContainText(`${title} v2`);
    await expect(diff.getByTestId('kn-doc-diff-line-added')).toHaveCount(3);

    await page.getByTestId('kn-doc-history-restore-button').click();
    await expect(dialog(page).getByTestId('kn-confirm-dialog-content')).toContainText('version 4');
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(notification(page, 'Version 1 restored as version 4.')).toBeVisible();
    await expect(versions).toHaveCount(4);
    await expect(page.getByTestId('kn-doc-history-version-4')).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(page.getByTestId('kn-doc-history-version-4')).toBeFocused();
    await expect(page.getByTestId('kn-doc-history-body')).toContainText('Ships on Monday.');
    const restored = await tm.api.get<DocPage>(`${pages(project.id)}/${first.id}`);
    expect(restored).toMatchObject({ version: 4, title, body: '# Release\n\nShips on Monday.' });

    await page.getByTestId('kn-doc-history-page-link').click();
    await expect(page.getByTestId('kn-doc-page-body')).toContainText('Ships on Monday.');
  });

  test('long unchanged runs are folded in the comparison', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const lines = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`);
    const doc = await owner.api.post<DocPage>(pages(project.id), {
      title: 'Long',
      body: lines.join('\n'),
    });
    const changed = [...lines];
    changed[14] = 'Line fifteen';
    await save(owner.api, project.id, doc, 'Long', changed.join('\n'));

    await openAs(page, owner.api, `${historyUrl(project.id, doc.id)}?view=changes`);
    const diff = page.getByTestId('kn-doc-history-diff');
    await expect(diff.getByTestId('kn-doc-diff-fold')).toHaveCount(2);
    await expect(diff.getByTestId('kn-doc-diff-fold').first()).toHaveText(/11 unchanged lines/);
    await expect(diff.getByTestId('kn-doc-diff-line-removed')).toHaveText(/Line 15/);
    await expect(diff.getByTestId('kn-doc-diff-line-added')).toHaveText(/Line fifteen/);
  });

  test('a stakeholder reads the history without a Restore button', async ({ page, newUser }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const doc = await owner.api.post<DocPage>(pages(project.id), {
      title: 'Roadmap',
      body: 'Draft',
    });
    await save(owner.api, project.id, doc, 'Roadmap', 'Final');

    await openAs(page, stakeholder.api, `${historyUrl(project.id, doc.id)}?version=1`);
    await expect(page.getByTestId('kn-doc-history-body')).toHaveText('Draft');
    await expect(page.getByTestId('kn-doc-history-restore-button')).toHaveCount(0);
    await page.getByTestId('kn-doc-history-view-changes').click();
    await expect(page.getByTestId('kn-doc-diff-line-added')).toHaveText(/Final/);
    await expect(page.getByTestId('kn-doc-history-restore-button')).toHaveCount(0);
  });

  test('the history fills the width beside the tree on wide screens', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await api.post<DocPage>(pages(project.id), {
      title: 'Roadmap',
      body: '## One\n\nFirst.\n\n## Two\n\nSecond.',
    });
    await save(api, project.id, doc, 'Roadmap', '## One\n\nFirst, again.\n\n## Two\n\nSecond.');
    await openAs(page, api, historyUrl(project.id, doc.id));
    await expect(page.getByTestId('kn-doc-history-body')).toContainText('First, again.');

    const docs = page.getByTestId('kn-project-docs-page');
    const content = page.getByTestId('kn-project-docs-content');
    for (const width of [1920, 3440]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(async () => {
        const [docsBox, contentBox] = await Promise.all([
          docs.boundingBox(),
          content.boundingBox(),
        ]);
        expect(contentBox!.x + contentBox!.width).toBeCloseTo(docsBox!.x + docsBox!.width, -1);
      }).toPass();
      await expect(page.getByTestId('kn-project-docs-outline-panel')).toHaveCount(0);
    }
  });
});
