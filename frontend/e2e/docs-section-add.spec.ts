// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { Api, dialog, expect, openAs, test, uniq } from './fixtures';
import { enterWriteMode } from './doc-modes';

interface DocPage {
  id: number;
  title: string;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;
const pageUrl = (projectId: number, pageId: number) => `/projects/${projectId}/docs/${pageId}`;

const BODY = [
  'Read this first.',
  '## Setup\n\nInstall it.',
  '### Linux\n\nUse the package.',
  '## Usage\n\nRun it.',
  '## Limits\n\nNone yet.',
].join('\n\n');

function createPage(api: Api, projectId: number, body: string): Promise<DocPage> {
  return api.post<DocPage>(pages(projectId), { title: uniq('Guide'), body });
}

function readPage(api: Api, projectId: number, pageId: number): Promise<DocPage> {
  return api.get<DocPage>(`${pages(projectId)}/${pageId}`);
}

/** Someone else saves the page with one text replaced. */
async function saveElsewhere(
  api: Api,
  projectId: number,
  pageId: number,
  from: string,
  to: string,
) {
  const current = await readPage(api, projectId, pageId);
  await api.put(`${pages(projectId)}/${pageId}`, {
    title: current.title,
    body: current.body.replace(from, to),
    baseVersion: current.version,
  });
}

/** Points at the section, as a writer does, then clicks the add button that appears under it. */
async function openAddAfter(page: Page, anchor: string) {
  const body = page.getByTestId('kn-doc-page-body');
  await body.locator(`#kn-md-${anchor}`).hover();
  const add = page.getByTestId(`kn-markdown-section-add-${anchor}`);
  await expect(add.locator('xpath=..')).toHaveCSS('opacity', '1');
  await add.click();
  await expect(page.getByTestId(`kn-doc-section-add-${anchor}`)).toBeVisible();
}

async function fillSection(page: Page, heading: string, text: string) {
  await page.getByTestId('kn-doc-section-add-heading').fill(heading);
  await page.getByTestId('kn-doc-editor-source').fill(text);
}

test.describe('docs section add', () => {
  test('adds a section between two sections and at the end of the page; the rest stays', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, BODY);
    await page.setViewportSize({ width: 1920, height: 1000 });
    await openAs(page, api, pageUrl(project.id, doc.id));

    await expect(page.getByTestId('kn-doc-page-body')).toBeVisible();
    await expect(page.getByTestId('kn-markdown-section-add-end')).toHaveCount(0);
    await enterWriteMode(page);
    await expect(page.getByTestId('kn-markdown-section-add-end')).toBeVisible();
    // Linux ends Setup: one button there, named after Setup. Limits ends the page.
    await expect(page.getByTestId('kn-markdown-section-add-linux')).toHaveCount(0);
    await expect(page.getByTestId('kn-markdown-section-add-limits')).toHaveCount(0);
    await expect(page.getByTestId('kn-markdown-section-add-setup')).toHaveAccessibleName(
      'Add a section after Setup',
    );

    // In the gap between the two sections: it hides neither the text above nor the heading below.
    await page.getByText('Use the package.').hover();
    const add = await page.getByTestId('kn-markdown-section-add-setup').boundingBox();
    const above = await page.getByText('Use the package.').boundingBox();
    const below = await page.locator('#kn-md-usage').boundingBox();
    expect(add!.y).toBeGreaterThanOrEqual(above!.y + above!.height);
    expect(add!.y + add!.height).toBeLessThanOrEqual(below!.y);

    await openAddAfter(page, 'setup');
    const editor = page.getByTestId('kn-doc-section-add-setup');
    await expect(editor).toContainText('New section after “Setup”');
    // At its place, after the section it follows (Linux ends Setup), before the next one.
    const linux = await page.getByText('Use the package.').boundingBox();
    const box = await editor.boundingBox();
    expect(box!.y).toBeGreaterThan(linux!.y + linux!.height);
    expect(box!.y + box!.height).toBeLessThan(
      (await page.locator('#kn-md-usage').boundingBox())!.y,
    );
    await expect(page.getByTestId('kn-doc-section-add-level-2')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByTestId('kn-doc-section-add-save').click();
    await expect(page.getByTestId('kn-doc-section-add-heading-error')).toContainText('heading');
    await expect(page.getByTestId('kn-doc-section-add-heading')).toBeFocused();
    await fillSection(page, 'Upgrade', 'Run the *script*.');
    const preview = page.getByTestId('kn-doc-editor-preview');
    await expect(preview.getByRole('heading', { level: 2, name: 'Upgrade' })).toBeVisible();
    await expect(preview.locator('em')).toHaveText('script');
    await page.getByTestId('kn-doc-section-add-save').click();
    await expect(editor).toHaveCount(0);

    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.getByRole('heading', { level: 2 })).toHaveText([
      'Setup',
      'Upgrade',
      'Usage',
      'Limits',
    ]);
    await expect(page.getByTestId('kn-markdown-section-edit-upgrade')).toBeFocused();
    await expect(
      page.getByTestId('kn-project-docs-outline-panel').getByText('Upgrade'),
    ).toBeVisible();

    await page.getByTestId('kn-markdown-section-add-end').click();
    const end = page.getByTestId('kn-doc-section-add-end');
    await expect(end).toBeVisible();
    await expect(page.getByTestId('kn-markdown-section-add-end')).toHaveCount(0);
    await page.getByTestId('kn-doc-section-add-level-3').click();
    await fillSection(page, 'Known issues', 'None.');
    await page.getByTestId('kn-doc-section-add-save').click();
    await expect(end).toHaveCount(0);
    await expect(body.getByRole('heading', { level: 3, name: 'Known issues' })).toBeVisible();

    const saved = await readPage(api, project.id, doc.id);
    expect(saved.body).toBe(
      [
        'Read this first.',
        '## Setup\n\nInstall it.',
        '### Linux\n\nUse the package.',
        '## Upgrade\n\nRun the *script*.',
        '## Usage\n\nRun it.',
        '## Limits\n\nNone yet.',
        '### Known issues\n\nNone.\n',
      ].join('\n\n'),
    );
    expect(saved.version).toBe(doc.version + 2);
  });

  test('adds after a section someone else left alone, and asks when they changed it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const doc = await createPage(owner.api, project.id, BODY);
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    await enterWriteMode(page);

    // Another section changed meanwhile: the add lands.
    await openAddAfter(page, 'usage');
    await saveElsewhere(other.api, project.id, doc.id, 'None yet.', 'Ten users.');
    await fillSection(page, 'Tips', 'Read the logs.');
    await page.getByTestId('kn-doc-section-add-save').click();
    await expect(page.getByTestId('kn-doc-section-add-usage')).toHaveCount(0);
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body).toContainText('Ten users.');
    await expect(body).toContainText('Read the logs.');

    // The section it follows changed meanwhile: the conflict dialog asks.
    await openAddAfter(page, 'usage');
    await saveElsewhere(other.api, project.id, doc.id, 'Run it.', 'Run it daily.');
    await fillSection(page, 'Backup', 'Copy the data.');
    await page.getByTestId('kn-doc-section-add-save').click();
    await expect(page.getByTestId('kn-doc-conflict-dialog')).toBeVisible();
    await expect(page.getByTestId('kn-doc-conflict-overwrite')).toHaveText('Add anyway');
    await page.getByTestId('kn-doc-conflict-overwrite').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(body).toContainText('Copy the data.');

    const saved = await readPage(owner.api, project.id, doc.id);
    expect(saved.body).toContain(
      '## Usage\n\nRun it daily.\n\n## Backup\n\nCopy the data.\n\n## Tips\n\nRead the logs.\n\n## Limits\n\nTen users.',
    );
  });
});
