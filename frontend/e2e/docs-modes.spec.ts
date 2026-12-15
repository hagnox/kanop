// SPDX-License-Identifier: AGPL-3.0-only
import { Api, dialog, expect, openAs, test, uniq } from './fixtures';
import { enterWriteMode, openSourceEditor } from './doc-modes';

interface DocPage {
  id: number;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;
const pageUrl = (projectId: number, pageId: number) => `/projects/${projectId}/docs/${pageId}`;

const BODY = [
  '## Setup',
  'Install it.',
  '### Linux',
  'Use the package.',
  '## Flow',
  '```mermaid\ngraph TD\n  A[Order] --> B[Payment]\n```',
  '## Limits',
  'None yet.',
].join('\n\n');

function createPage(api: Api, projectId: number): Promise<DocPage> {
  return api.post<DocPage>(pages(projectId), { title: uniq('Guide'), body: BODY });
}

test.describe('docs read and write modes', () => {
  test('a stakeholder sees no edit control, even from a write mode link', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const reader = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, reader.user.id, ['STAKEHOLDER']);
    const doc = await createPage(owner.api, project.id);

    await openAs(page, reader.api, `${pageUrl(project.id, doc.id)}?mode=edit`);
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.locator('figure img')).toBeVisible();
    await expect(page.getByTestId('kn-doc-page-edit-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-source-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-done-button')).toHaveCount(0);
    await expect(page.locator('kn-markdown-edit-button')).toHaveCount(0);
  });

  test('a writer reads a clean page, switches to write mode and stays there on reload', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id);
    await openAs(page, api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.locator('figure img')).toBeVisible();
    await expect(page.locator('kn-markdown-edit-button')).toHaveCount(0);

    const headingTops = () =>
      body.evaluate((root) =>
        [...root.querySelectorAll('h2, h3')].map(
          (h) => h.getBoundingClientRect().top - root.getBoundingClientRect().top,
        ),
      );
    const readTops = await headingTops();

    await enterWriteMode(page);
    await expect(page).toHaveURL(/\?mode=edit$/);
    await expect(page.getByTestId('kn-doc-page-done-button')).toBeFocused();
    await expect(page.getByTestId('kn-markdown-diagram-edit-0')).toBeVisible();
    // Switching modes moves no text above the diagram: the writer keeps their place. Below it,
    // the text moves down by the bar that holds the diagram's button.
    const writeTops = await headingTops();
    expect(writeTops.slice(0, 3)).toEqual(readTops.slice(0, 3));
    const bar = await page
      .getByTestId('kn-doc-page-body')
      .locator('.kn-md-diagram-edit')
      .evaluate(
        (button) =>
          button.getBoundingClientRect().height +
          parseFloat(getComputedStyle(button).marginBlockEnd),
      );
    expect(writeTops[3] - readTops[3]).toBeCloseTo(bar, 0);
    const setup = page.getByTestId('kn-markdown-section-edit-setup');
    const linux = page.getByTestId('kn-markdown-section-edit-linux');
    // In view without pointing at anything.
    await expect(setup).toBeVisible();

    // The innermost section under the pointer or the keyboard focus is outlined, not its parent.
    const block = (anchor: string) =>
      body.locator('section.kn-md-section-block', { has: page.locator(`> #kn-md-${anchor}`) });
    const transparent = 'rgba(0, 0, 0, 0)';
    await expect(block('setup')).toHaveCSS('outline-color', transparent);
    await page.getByText('Use the package.').hover();
    await expect(block('linux')).not.toHaveCSS('outline-color', transparent);
    await expect(block('setup')).toHaveCSS('outline-color', transparent);
    await page.mouse.move(0, 0);
    await setup.focus();
    await expect(block('setup')).not.toHaveCSS('outline-color', transparent);
    await expect(block('linux')).toHaveCSS('outline-color', transparent);

    await page.reload();
    await expect(linux).toBeVisible();
    await expect(page.getByTestId('kn-doc-page-done-button')).toBeVisible();

    // The three header buttons wrap under the title instead of pushing Done off screen.
    await page.setViewportSize({ width: 768, height: 900 });
    await expect(page.getByTestId('kn-doc-page-done-button')).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    // The line under the title stays on one line, whole, above the buttons.
    const meta = page.getByTestId('kn-doc-page-meta');
    await expect(meta).toContainText(user.lastName);
    const line = await meta.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(element).lineHeight),
      cut: element.scrollWidth > element.clientWidth,
    }));
    expect(line.height).toBeLessThan(line.lineHeight * 1.5);
    expect(line.cut).toBe(false);
    const [metaBox, doneBox] = await Promise.all([
      meta.boundingBox(),
      page.getByTestId('kn-doc-page-done-button').boundingBox(),
    ]);
    expect(doneBox!.y).toBeGreaterThanOrEqual(metaBox!.y + metaBox!.height);
  });

  test('a writer edits one section, then Done goes back to read mode', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id);
    await openAs(page, api, `${pageUrl(project.id, doc.id)}?mode=edit`);

    await page.getByTestId('kn-markdown-section-edit-linux').click();
    const editor = page.getByTestId('kn-doc-section-editor-linux');
    const source = editor.getByTestId('kn-doc-editor-source');
    await expect(source).toHaveValue('### Linux\n\nUse the package.');
    await source.fill('### Linux\n\nUse the snap.');
    await editor.getByTestId('kn-doc-section-save').click();
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body).toContainText('Use the snap.');
    // Back on the section's pencil, even though the diagram above is drawn again after the save.
    await expect(page.getByTestId('kn-markdown-section-edit-linux')).toBeFocused();

    await page.getByTestId('kn-doc-page-done-button').click();
    await expect(page).not.toHaveURL(/mode=/);
    await expect(page.getByTestId('kn-doc-page-edit-button')).toBeVisible();
    await expect(page.locator('kn-markdown-edit-button')).toHaveCount(0);

    const saved = await api.get<DocPage>(`${pages(project.id)}/${doc.id}`);
    expect(saved.body).toBe(BODY.replace('Use the package.', 'Use the snap.'));
    expect(saved.version).toBe(doc.version + 1);
  });

  test('a writer edits the intro alone, even when its text comes back below; the sections stay', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await api.post<DocPage>(pages(project.id), {
      title: uniq('Guide'),
      body: `None yet.\n\n${BODY}`,
    });
    await page.setViewportSize({ width: 1920, height: 1000 });
    await openAs(page, api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.locator('figure img')).toBeVisible();
    const setupTop = () =>
      body.evaluate(
        (root) =>
          root.querySelector('#kn-md-setup')!.getBoundingClientRect().top -
          root.getBoundingClientRect().top,
      );
    const readTop = await setupTop();

    await enterWriteMode(page);
    const pencil = page.getByTestId('kn-markdown-intro-edit');
    await expect(pencil).toBeVisible();
    // A one-line intro keeps its height with the button beside it.
    expect(await setupTop()).toBe(readTop);
    // At the start of the intro's line, as a section's button is next to its heading.
    const [pencilBox, bodyBox] = await Promise.all([pencil.boundingBox(), body.boundingBox()]);
    expect(Math.abs(pencilBox!.x - bodyBox!.x)).toBeLessThan(2);
    await pencil.click();
    const editor = page.getByTestId('kn-doc-section-editor-intro');
    const source = editor.getByTestId('kn-doc-editor-source');
    await expect(source).toHaveValue('None yet.');
    await expect(editor).toContainText('Editing the introduction');
    // The sections below stay on the page.
    await expect(page.locator('#kn-md-setup')).toBeVisible();
    await source.fill('Read this before anything else.');
    await editor.getByTestId('kn-doc-section-save').click();
    await expect(page.getByTestId('kn-doc-page-body')).toContainText('before anything else');
    await expect(pencil).toBeFocused();

    const saved = await api.get<DocPage>(`${pages(project.id)}/${doc.id}`);
    expect(saved.body).toBe(`Read this before anything else.\n\n${BODY}`);
    expect(saved.version).toBe(doc.version + 1);
  });

  test('a page without any heading is edited as one section', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await api.post<DocPage>(pages(project.id), {
      title: uniq('Note'),
      body: 'Just a note.\n\nTwo lines.',
    });
    await openAs(page, api, `${pageUrl(project.id, doc.id)}?mode=edit`);

    await page.getByTestId('kn-markdown-intro-edit').click();
    const editor = page.getByTestId('kn-doc-section-editor-intro');
    const source = editor.getByTestId('kn-doc-editor-source');
    await expect(source).toHaveValue('Just a note.\n\nTwo lines.');
    await expect(page.getByTestId('kn-doc-editor-title')).toHaveCount(0);
    await source.fill('Just a note.\n\nThree lines.');
    await editor.getByTestId('kn-doc-section-save').click();
    // The editor's preview shows the text too: the save is done once the editor closes.
    await expect(editor).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-body')).toContainText('Three lines.');
    const saved = await api.get<DocPage>(`${pages(project.id)}/${doc.id}`);
    expect(saved.body).toBe('Just a note.\n\nThree lines.');
    expect(saved.version).toBe(doc.version + 1);
  });

  test('Edit all opens the whole-page editor, and unsaved edits are guarded', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id);
    await openAs(page, api, pageUrl(project.id, doc.id));

    await openSourceEditor(page);
    const source = page.getByTestId('kn-doc-editor-source');
    await expect(source).toHaveValue(BODY);
    await expect(page.getByTestId('kn-doc-editor-title')).toBeVisible();
    await source.fill('Half written.');

    await page.getByTestId('kn-doc-page-cancel-button').click();
    const confirm = dialog(page).filter({ hasText: 'Discard changes?' });
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(source).toHaveValue('Half written.');

    await page.getByTestId('kn-doc-page-cancel-button').click();
    await confirm.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(page.getByTestId('kn-doc-page-done-button')).toBeVisible();
    await expect(page.getByTestId('kn-markdown-section-edit-setup')).toBeVisible();
    expect((await api.get<DocPage>(`${pages(project.id)}/${doc.id}`)).version).toBe(doc.version);
  });
});
