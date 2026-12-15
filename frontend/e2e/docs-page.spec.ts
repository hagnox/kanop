// SPDX-License-Identifier: AGPL-3.0-only
import { Browser, Page } from '@playwright/test';
import { Api, dialog, expect, openAs, test, uniq } from './fixtures';
import { openSourceEditor, sideBySideEditor } from './doc-modes';

interface DocPage {
  id: number;
  uid: number;
  reference: string;
  title: string;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;
const pageUrl = (projectId: number, pageId: number) => `/projects/${projectId}/docs/${pageId}`;

function createPage(api: Api, projectId: number, title: string, body = ''): Promise<DocPage> {
  return api.post<DocPage>(pages(projectId), { title, body });
}

function readPage(api: Api, projectId: number, pageId: number): Promise<DocPage> {
  return api.get<DocPage>(`${pages(projectId)}/${pageId}`);
}

/** Opens the page in the editor and waits for its source. */
async function startEditing(page: Page) {
  await openSourceEditor(page);
}

/** Another browser of `api`'s user on the page, with its event stream open. */
async function otherBrowser(browser: Browser, api: Api, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAs(page, api, path);
  await expect(page.getByTestId('kn-doc-page-title')).toBeVisible();
  return { context, page };
}

test.describe('docs page', () => {
  test('a team member writes a page with the live preview and a reference', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const guide = await createPage(tm.api, project.id, uniq('Guide'));
    const install = await createPage(tm.api, project.id, 'Install');

    await sideBySideEditor(page);
    await openAs(page, tm.api, pageUrl(project.id, guide.id));
    await expect(page.getByTestId('kn-doc-page-empty')).toBeVisible();
    await page.getByTestId('kn-doc-page-write-button').click();

    const source = page.getByTestId('kn-doc-editor-source');
    await source.fill('# Overview\n\nThe team ships every week.\n\nSee ');
    const preview = page.getByTestId('kn-doc-editor-preview');
    await expect(preview.getByRole('heading', { name: 'Overview' })).toBeVisible();

    await page.getByTestId('kn-doc-editor-tool-reference').click();
    await dialog(page).getByTestId('kn-doc-reference-search').fill('Inst');
    await dialog(page).getByTestId(`kn-doc-reference-option-${install.reference}`).click();
    await expect(source).toHaveValue(new RegExp(`See ${install.reference}$`));
    // The closing dialog gives the focus back to the source.
    await expect(dialog(page)).toHaveCount(0);
    await expect(source).toBeFocused();
    await expect(preview.getByRole('link', { name: install.reference })).toBeVisible();

    await source.press('End');
    await source.press('Shift+Home');
    await page.getByTestId('kn-doc-editor-tool-bold').click();
    await expect(source).toHaveValue(new RegExp(`\\*\\*See ${install.reference}\\*\\*$`));
    await expect(preview.locator('strong')).toHaveText(`See ${install.reference}`);

    await page.getByTestId('kn-doc-editor-title').fill('Team guide');
    await page.getByTestId('kn-doc-page-save-button').click();

    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Team guide');
    await expect(page.getByTestId(`kn-doc-tree-title-${guide.uid}`)).toHaveText('Team guide');
    const saved = await readPage(tm.api, project.id, guide.id);
    expect(saved.version).toBe(2);
    expect(saved.body).toBe(
      `# Overview\n\nThe team ships every week.\n\n**See ${install.reference}**`,
    );
  });

  test('a page read in another browser follows a save, and concurrent edits ask what to keep', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const doc = await createPage(owner.api, project.id, uniq('Spec'), 'First draft.');

    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    const second = await otherBrowser(browser, other.api, pageUrl(project.id, doc.id));
    await expect(second.page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText(
      'First draft.',
    );

    await startEditing(page);
    await page.getByTestId('kn-doc-editor-source').fill('Second draft.');
    await page.getByTestId('kn-doc-page-save-button').click();
    await expect(page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText(
      'Second draft.',
    );
    await expect(second.page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText(
      'Second draft.',
    );

    await startEditing(page);
    await page.getByTestId('kn-doc-editor-source').fill('Mine.');
    await startEditing(second.page);
    await second.page.getByTestId('kn-doc-editor-source').fill('Theirs.');
    await second.page.getByTestId('kn-doc-page-save-button').click();
    await expect(second.page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText(
      'Theirs.',
    );

    await expect(page.getByTestId('kn-doc-page-remote-change-text')).toContainText(
      other.user.firstName,
    );
    await expect(page.getByTestId('kn-doc-editor-source')).toHaveValue('Mine.');
    // Scrolled down, the notice stays in sight over the editor's sticky toolbar.
    await page.setViewportSize({ width: 1280, height: 480 });
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
    );
    await expect(page.getByTestId('kn-doc-editor-toolbar')).toBeInViewport();
    const notice = page.getByTestId('kn-doc-page-remote-change-text');
    await expect(notice).toBeInViewport();
    expect(
      await notice.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + 4, box.top + box.height / 2);
        return !!hit && element.contains(hit);
      }),
      'nothing covers the notice',
    ).toBe(true);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByTestId('kn-doc-page-save-button').click();
    await expect(dialog(page).getByTestId('kn-doc-conflict-content')).toContainText(
      other.user.firstName,
    );
    await dialog(page).getByTestId('kn-doc-conflict-reload').click();
    await expect(page.getByTestId('kn-doc-editor-source')).toHaveValue('Theirs.');
    await expect(dialog(page)).toHaveCount(0);

    await page.getByTestId('kn-doc-editor-source').fill('Mine again.');
    await openSourceEditor(second.page);
    await second.page.getByTestId('kn-doc-editor-source').fill('Theirs again.');
    await second.page.getByTestId('kn-doc-page-save-button').click();
    await expect(second.page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText(
      'Theirs again.',
    );
    await page.getByTestId('kn-doc-page-save-button').click();
    await dialog(page).getByTestId('kn-doc-conflict-overwrite').click();
    await expect(page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText('Mine again.');
    await expect(second.page.getByTestId('kn-doc-page-body').locator('.kn-md')).toHaveText(
      'Mine again.',
    );
    expect((await readPage(owner.api, project.id, doc.id)).version).toBe(5);
    await second.context.close();
  });

  test('leaving a page with unsaved changes asks first', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await createPage(owner.api, project.id, uniq('Draft'), 'Kept text.');
    const next = await createPage(owner.api, project.id, 'Next');

    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    await startEditing(page);
    await page.getByTestId('kn-doc-editor-source').fill('Unsaved text.');

    await page.getByTestId(`kn-doc-tree-row-${next.uid}`).click();
    await expect(dialog(page).getByTestId('kn-confirm-dialog-content')).toBeVisible();
    await dialog(page).getByTestId('kn-confirm-dialog-no').click();
    await expect(page).toHaveURL(new RegExp(`/docs/${doc.id}(\\?mode=edit)?$`));
    await expect(page.getByTestId('kn-doc-editor-source')).toHaveValue('Unsaved text.');

    await page.getByTestId(`kn-doc-tree-row-${next.uid}`).click();
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(page).toHaveURL(new RegExp(`/docs/${next.id}$`));
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Next');
    expect((await readPage(owner.api, project.id, doc.id)).body).toBe('Kept text.');
  });

  test('Save and Cancel stay in view while writing at the end of a long page', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const body = Array.from({ length: 60 }, (_, i) => `## Part ${i}\n\nLine ${i}.`).join('\n\n');
    const doc = await createPage(owner.api, project.id, uniq('Long'), body);

    for (const [width, height] of [
      [375, 812],
      [1280, 800],
      [3440, 1440],
    ]) {
      await page.setViewportSize({ width, height });
      await openAs(page, owner.api, pageUrl(project.id, doc.id));
      await startEditing(page);
      const source = page.getByTestId('kn-doc-editor-source');
      await source.press('Control+End');
      await page.evaluate(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
      for (const id of ['kn-doc-page-save-button', 'kn-doc-page-cancel-button']) {
        const button = page.getByTestId(id);
        await expect(button, `${id} at ${width} px`).toBeInViewport();
        expect(
          await button.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const hit = document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2,
            );
            return !!hit && element.contains(hit);
          }),
          `nothing covers ${id} at ${width} px`,
        ).toBe(true);
      }
      // The tools stick right under the header, not behind it, once the page has measured both.
      const header = page.getByTestId('kn-doc-page-header');
      const toolbar = page.getByTestId('kn-doc-editor-toolbar');
      await expect(toolbar).toBeInViewport();
      await expect
        .poll(async () => {
          const [tools, top] = await Promise.all([toolbar.boundingBox(), header.boundingBox()]);
          return tools!.y - (top!.y + top!.height);
        })
        .toBeGreaterThanOrEqual(-1);
      if (width === 375) {
        // One line beside Cancel and Save (a 36 px button row and its 0.5rem padding), not the
        // 200 px of a wrapped title, meta and button row: the typed text keeps the screen.
        expect((await header.boundingBox())!.height).toBeLessThan(80);
      }
      await page.getByTestId('kn-doc-page-cancel-button').click();
      await expect(source).toHaveCount(0);
    }
  });

  test('on a phone the editor keeps its tools, its title and a change notice to one line', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const title = 'Architecture overview of the payment service and its queues';
    const body = Array.from({ length: 40 }, (_, i) => `## Part ${i}\n\nLine ${i}.`).join('\n\n');
    const doc = await createPage(owner.api, project.id, title, body);

    await page.setViewportSize({ width: 375, height: 812 });
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    await startEditing(page);

    // One row of tools that scrolls sideways, not two rows of 86 px stuck at the top.
    const toolbar = page.getByTestId('kn-doc-editor-toolbar');
    expect((await toolbar.boundingBox())!.height).toBeLessThan(56);
    const tools = page.getByTestId('kn-doc-editor-tools');
    expect(await tools.evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
    const tops = await tools
      .locator('button')
      .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);

    // A tool past the edge comes into view when the keyboard reaches it.
    await page.getByTestId('kn-doc-editor-tool-code').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('kn-doc-editor-tool-table')).toBeFocused();
    await expect(page.getByTestId('kn-doc-editor-tool-table')).toBeInViewport({ ratio: 1 });

    // The header names the page without the "Editing" prefix, whole in a hint.
    const short = page.getByTestId('kn-doc-page-title-short');
    await expect(short).toBeVisible();
    await expect(short).toHaveText(title);
    const heading = page.getByTestId('kn-doc-page-title');
    expect((await heading.getByText(/^Editing/).boundingBox())?.width).toBeLessThanOrEqual(1);
    await expect(heading).toHaveAccessibleName(`Editing ${title}`);
    await short.hover();
    await expect(page.locator('tui-hint')).toHaveText(title);
    await page.mouse.move(0, 400);

    // Someone else saves: the notice says who and offers Reload on one line.
    await owner.api.put(`${pages(project.id)}/${doc.id}`, {
      title,
      body: `${body}\n\nMore.`,
      baseVersion: doc.version,
    });
    const notice = page.getByTestId('kn-doc-page-remote-change');
    await expect(notice).toBeVisible();
    expect((await notice.boundingBox())!.height).toBeLessThan(72);
    await expect(page.getByTestId('kn-doc-page-remote-change-reload')).toBeVisible();

    // At the end of the text the Write / Preview tabs are still at hand, under the stuck header.
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
    );
    for (const id of ['kn-doc-editor-tab-write', 'kn-doc-editor-tab-preview']) {
      const tab = page.getByTestId(id);
      await expect(tab).toBeInViewport();
      expect(
        await tab.evaluate((element) => {
          const box = element.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return !!hit && element.contains(hit);
        }),
        `nothing covers ${id}`,
      ).toBe(true);
    }
    await page.getByTestId('kn-doc-editor-tab-preview').click();
    await expect(page.getByTestId('kn-doc-editor-preview')).toBeVisible();
  });

  test('Edit all from far down a page in write mode opens the editor at its title', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const body = Array.from({ length: 40 }, (_, i) => `## Part ${i}\n\nLine ${i}.`).join('\n\n');
    const doc = await createPage(owner.api, project.id, uniq('Long'), body);

    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await openAs(page, owner.api, pageUrl(project.id, doc.id));
      await page.getByTestId('kn-doc-page-edit-button').click();
      await page.evaluate(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
      await page.getByTestId('kn-doc-page-source-button').click();
      const field = page.getByTestId('kn-doc-editor-title');
      await expect(field).toBeInViewport();
      expect(
        await field.evaluate((element) => {
          const box = element.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + 8, box.top + box.height / 2);
          return !!hit && element.contains(hit);
        }),
        `the header leaves the title field free at ${width} px`,
      ).toBe(true);
      await page.getByTestId('kn-doc-page-cancel-button').click();
    }
  });

  test('side by side, the preview shows the section the cursor is in', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const body = Array.from({ length: 40 }, (_, i) => `## Part ${i}\n\nLine ${i}.`).join('\n\n');
    const doc = await createPage(owner.api, project.id, uniq('Long'), body);

    await sideBySideEditor(page);
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    await startEditing(page);
    const source = page.getByTestId('kn-doc-editor-source');
    const preview = page.getByTestId('kn-doc-editor-preview');
    const headingOffset = (name: string) =>
      preview.evaluate((pane, text) => {
        const heading = [...pane.querySelectorAll('h2')].find(
          (element) => element.textContent?.trim() === text,
        )!;
        return heading.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      }, name);

    await source.evaluate((area: HTMLTextAreaElement) => {
      const at = area.value.indexOf('Line 30.');
      area.focus();
      area.setSelectionRange(at, at);
    });
    await source.press('ArrowRight');
    await expect.poll(() => headingOffset('Part 30')).toBeLessThan(40);
    expect(await headingOffset('Part 30')).toBeGreaterThanOrEqual(0);

    await source.press('Control+Home');
    await expect.poll(() => headingOffset('Part 0')).toBeLessThan(40);
    expect(await headingOffset('Part 0')).toBeGreaterThanOrEqual(0);
  });

  test('a stakeholder reads a page without an Edit button', async ({ page, newUser }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const doc = await createPage(owner.api, project.id, uniq('Roadmap'), '## Goals\n\n- Ship');

    await openAs(page, stakeholder.api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.getByRole('heading', { name: 'Goals' })).toBeVisible();
    await expect(body.getByRole('listitem')).toHaveText('Ship');
    await expect(page.getByTestId('kn-doc-page-edit-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-docs-create-button')).toHaveCount(0);
  });
});
