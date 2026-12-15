// SPDX-License-Identifier: AGPL-3.0-only
import { Browser, Locator, Page } from '@playwright/test';
import { Api, dialog, expect, openAs, test, uniq } from './fixtures';
import { enterWriteMode, ensureWriteMode } from './doc-modes';

interface DocPage {
  id: number;
  uid: number;
  title: string;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;
const pageUrl = (projectId: number, pageId: number) => `/projects/${projectId}/docs/${pageId}`;

const BODY = [
  '# Guide',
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

const editor = (page: Page, anchor: string) => page.getByTestId(`kn-doc-section-editor-${anchor}`);
const sourceOf = (page: Page, anchor: string) =>
  editor(page, anchor).getByTestId('kn-doc-editor-source');

async function openSection(page: Page, anchor: string): Promise<Locator> {
  await ensureWriteMode(page);
  await page.getByTestId(`kn-markdown-section-edit-${anchor}`).click();
  await expect(sourceOf(page, anchor)).toBeVisible();
  return sourceOf(page, anchor);
}

async function saveSection(page: Page, anchor: string) {
  await editor(page, anchor).getByTestId('kn-doc-section-save').click();
}

/** The caret of a field, to tell it was kept. */
const caret = (field: Locator) =>
  field.evaluate((area: HTMLTextAreaElement) => [area.selectionStart, area.selectionEnd]);

async function otherBrowser(browser: Browser, api: Api, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAs(page, api, path);
  await expect(page.getByTestId('kn-doc-page-body')).toBeVisible();
  return { context, page };
}

test.describe('docs section edit', () => {
  test('a section opens at its place; two open at once are saved one after the other', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, BODY);
    await openAs(page, api, pageUrl(project.id, doc.id));

    const usage = page.getByTestId('kn-markdown-section-edit-usage');
    await expect(usage).toHaveCount(0);
    await enterWriteMode(page);
    await expect(usage).toBeVisible();
    await expect(usage).toHaveAccessibleName('Edit the section Usage');

    const body = page.getByTestId('kn-doc-page-body');
    const setup = await openSection(page, 'setup');
    await expect(editor(page, 'setup')).toContainText('Editing the section Setup');
    await expect(setup).toHaveValue('## Setup\n\nInstall it.\n\n### Linux\n\nUse the package.');
    // At its place: below the heading before it, above the next one, which still reads as before.
    const above = await body.locator('#kn-md-guide').boundingBox();
    const box = await editor(page, 'setup').boundingBox();
    const below = await body.locator('#kn-md-usage').boundingBox();
    expect(box!.y).toBeGreaterThan(above!.y + above!.height);
    expect(box!.y + box!.height).toBeLessThan(below!.y);
    await expect(body.locator('#kn-md-setup')).toBeHidden();
    await expect(page.getByTestId('kn-doc-editor-title')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-done-button')).toBeVisible();

    const limits = await openSection(page, 'limits');
    await setup.fill('## Setup\n\nInstall it with one command.');
    await limits.fill('## Limits\n\nTen users.');
    await limits.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(4, 4));

    await saveSection(page, 'setup');
    await expect(editor(page, 'setup')).toHaveCount(0);
    await expect(body).toContainText('Install it with one command.');
    await expect(page.getByTestId('kn-markdown-section-edit-setup')).toBeFocused();
    // The other section keeps its text and its caret through the page drawn again.
    await expect(limits).toHaveValue('## Limits\n\nTen users.');
    expect(await caret(limits)).toEqual([4, 4]);

    await saveSection(page, 'limits');
    await expect(editor(page, 'limits')).toHaveCount(0);
    await expect(body).toContainText('Ten users.');
    await expect(dialog(page)).toHaveCount(0);

    // Cancel closes an unchanged section and gives the focus back to its pencil.
    await openSection(page, 'usage');
    await editor(page, 'usage').getByTestId('kn-doc-section-cancel').click();
    await expect(editor(page, 'usage')).toHaveCount(0);
    await expect(usage).toBeFocused();

    const saved = await readPage(api, project.id, doc.id);
    expect(saved.body).toBe(
      [
        '# Guide',
        '## Setup\n\nInstall it with one command.',
        '## Usage\n\nRun it.',
        '## Limits\n\nTen users.',
      ].join('\n\n'),
    );
    expect(saved.version).toBe(doc.version + 2);
  });

  test('an open section keeps its text and caret while a colleague saves another one', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const doc = await createPage(owner.api, project.id, BODY);

    await openAs(page, owner.api, `${pageUrl(project.id, doc.id)}?mode=edit`);
    const second = await otherBrowser(
      browser,
      other.api,
      `${pageUrl(project.id, doc.id)}?mode=edit`,
    );

    const usage = await openSection(page, 'usage');
    await usage.fill('## Usage\n\nRun it daily.');
    await usage.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(9, 9));

    const limits = await openSection(second.page, 'limits');
    await limits.fill('## Limits\n\nTen users.');
    await saveSection(second.page, 'limits');
    await expect(editor(second.page, 'limits')).toHaveCount(0);

    // The colleague's change shows live; the open section is the same field, still focused.
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body).toContainText('Ten users.');
    await expect(usage).toHaveValue('## Usage\n\nRun it daily.');
    await expect(usage).toBeFocused();
    expect(await caret(usage)).toEqual([9, 9]);

    await saveSection(page, 'usage');
    await expect(dialog(page)).toHaveCount(0);
    await expect(body).toContainText('Run it daily.');
    await expect(second.page.getByTestId('kn-doc-page-body')).toContainText('Run it daily.');

    const saved = await readPage(owner.api, project.id, doc.id);
    expect(saved.body).toContain('## Usage\n\nRun it daily.\n\n## Limits\n\nTen users.');
    expect(saved.body).toContain('### Linux\n\nUse the package.');
    await second.context.close();
  });

  test('at 1280 px a section editor has Write and Preview tabs; leaving a changed one names it', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, BODY);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openAs(page, api, pageUrl(project.id, doc.id));

    // In the page's column, side by side would leave each half about 320 px.
    const usage = await openSection(page, 'usage');
    await expect(editor(page, 'usage').getByTestId('kn-doc-editor-tab-write')).toBeVisible();
    await editor(page, 'usage').getByTestId('kn-doc-editor-tab-preview').click();
    await expect(editor(page, 'usage').getByTestId('kn-doc-editor-preview')).toContainText(
      'Run it.',
    );
    await editor(page, 'usage').getByTestId('kn-doc-editor-tab-write').click();

    await usage.fill('## Usage\n\nRun it twice.');
    await usage.press('Escape');
    const question = dialog(page).filter({
      hasText: 'Your unsaved changes to “Usage” will be lost.',
    });
    await question.getByRole('button', { name: 'Keep editing' }).click();
    await expect(usage).toHaveValue('## Usage\n\nRun it twice.');
    await editor(page, 'usage').getByTestId('kn-doc-section-cancel').click();
    await question.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(editor(page, 'usage')).toHaveCount(0);

    // The whole-page editor has the same column, so the same tabs.
    await page.getByTestId('kn-doc-page-source-button').click();
    await expect(page.getByTestId('kn-doc-editor-tab-write')).toBeVisible();
    await expect(page.getByTestId('kn-doc-editor-preview')).toHaveCount(0);
  });

  test('side by side on a wide screen, the preview label is level with the source label', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, BODY);
    await page.setViewportSize({ width: 1920, height: 1000 });
    await openAs(page, api, pageUrl(project.id, doc.id));

    await openSection(page, 'setup');
    const label = editor(page, 'setup').getByTestId('kn-doc-editor-preview-title');
    await expect(label).toBeVisible();
    // The tops of the two texts: the field's label box is taller than its text.
    const tops = await editor(page, 'setup').evaluate((root) =>
      ['.source-field label', '[data-testid="kn-doc-editor-preview-title"]'].map((selector) => {
        const range = document.createRange();
        range.selectNodeContents(root.querySelector(selector)!);
        return range.getClientRects()[0].top;
      }),
    );
    expect(Math.abs(tops[0] - tops[1])).toBeLessThanOrEqual(4);
  });

  test('a section around or inside an open one does not open', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, BODY);
    await openAs(page, api, `${pageUrl(project.id, doc.id)}?mode=edit`);

    await openSection(page, 'linux');
    const setup = page.getByTestId('kn-markdown-section-edit-setup');
    await expect(setup).toHaveAttribute('aria-disabled', 'true');
    await setup.hover();
    await expect(page.locator('tui-hint')).toContainText('An open editor holds this section');
    // Taiga's disabled state takes no pointer events: a forced click reaches the button anyway.
    await setup.click({ force: true });
    await expect(editor(page, 'setup')).toHaveCount(0);
    // A section beside it opens.
    await openSection(page, 'usage');

    await editor(page, 'linux').getByTestId('kn-doc-section-cancel').click();
    await expect(setup).not.toHaveAttribute('aria-disabled');
    await openSection(page, 'setup');
    // Its sub-section is in the open editor: no pencil of its own to press.
    await expect(page.getByTestId('kn-markdown-section-edit-linux')).toBeHidden();
  });

  test('a conflict on one section asks about that section only, the other stays open', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const doc = await createPage(owner.api, project.id, BODY);
    await openAs(page, owner.api, `${pageUrl(project.id, doc.id)}?mode=edit`);

    const usage = await openSection(page, 'usage');
    const limits = await openSection(page, 'limits');
    await usage.fill('## Usage\n\nRun it daily.');
    await limits.fill('## Limits\n\nTen users.');
    await saveElsewhere(other.api, project.id, doc.id, 'Run it.', 'Run it weekly.');

    await saveSection(page, 'usage');
    const conflict = page.getByTestId('kn-doc-conflict-dialog');
    await expect(conflict).toBeVisible();
    await page.getByTestId('kn-doc-conflict-reload').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(usage).toHaveValue('## Usage\n\nRun it weekly.');
    await expect(limits).toHaveValue('## Limits\n\nTen users.');

    await saveSection(page, 'limits');
    await expect(editor(page, 'limits')).toHaveCount(0);
    const saved = await readPage(owner.api, project.id, doc.id);
    expect(saved.body).toContain('## Usage\n\nRun it weekly.\n\n## Limits\n\nTen users.');
  });

  test('Done and leaving the page ask what to do with every changed section', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, BODY);
    const next = await createPage(api, project.id, 'Another page.');
    await openAs(page, api, `${pageUrl(project.id, doc.id)}?mode=edit`);

    async function changeTwo() {
      await (await openSection(page, 'usage')).fill('## Usage\n\nRun it daily.');
      await (await openSection(page, 'limits')).fill('## Limits\n\nTen users.');
    }
    const drafts = page.getByTestId('kn-doc-drafts-dialog');

    await changeTwo();
    await page.getByTestId('kn-doc-page-done-button').click();
    await expect(drafts.getByTestId('kn-doc-drafts-sections')).toHaveText(/Usage\s*Limits/);
    await drafts.getByTestId('kn-doc-drafts-stay').click();
    await expect(page).toHaveURL(/mode=edit/);
    await expect(sourceOf(page, 'usage')).toHaveValue('## Usage\n\nRun it daily.');

    // Leaving for another page asks the same.
    await page.getByTestId(`kn-doc-tree-link-${next.uid}`).click();
    await expect(drafts).toBeVisible();
    await drafts.getByTestId('kn-doc-drafts-stay').click();
    await expect(page).toHaveURL(new RegExp(`/docs/${doc.id}\\?mode=edit`));

    await page.getByTestId('kn-doc-page-done-button').click();
    await drafts.getByTestId('kn-doc-drafts-discard').click();
    await expect(page).not.toHaveURL(/mode=/);
    expect((await readPage(api, project.id, doc.id)).version).toBe(doc.version);

    await changeTwo();
    await page.getByTestId('kn-doc-page-done-button').click();
    await drafts.getByTestId('kn-doc-drafts-save').click();
    await expect(page).not.toHaveURL(/mode=/);
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body).toContainText('Run it daily.');
    await expect(body).toContainText('Ten users.');
    const saved = await readPage(api, project.id, doc.id);
    expect(saved.body).toContain('## Usage\n\nRun it daily.\n\n## Limits\n\nTen users.');
    expect(saved.version).toBe(doc.version + 2);
  });
});
