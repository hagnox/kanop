// SPDX-License-Identifier: AGPL-3.0-only
import { FrameLocator, Page } from '@playwright/test';
import { fakeDrawio } from './drawio-fake';
import { app, dialog, expect, notification, openAs, test, uniq } from './fixtures';
import { expectClearOfDiagram, openSourceEditor } from './doc-modes';

/**
 * draw.io is off in the default run: the editor has no diagram button. The editor itself is
 * opt-in, like SSO, and is the doc-diagrams app, enabled by the specs in their projects:
 *   docker compose -f docker/compose.drawio.yml up -d
 *   KANOP_E2E_DRAWIO=1 npm run e2e -- docs-drawio
 * KANOP_E2E_DRAWIO_URL changes the draw.io address (default http://localhost:8085), and
 * KANOP_E2E_DRAWIO_FAKE=1 serves a stand-in editor at that address instead (e2e/drawio-fake.ts),
 * e.g. KANOP_E2E_DRAWIO_URL=http://drawio.localhost:8099.
 */
const DRAWIO_URL = process.env['KANOP_E2E_DRAWIO_URL'] ?? '';
const FAKE = process.env['KANOP_E2E_DRAWIO_FAKE'] === '1';

interface DocPage {
  id: number;
  body: string;
}

interface DocAttachment {
  id: number;
  kind: string;
  name: string;
  size: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;

test.describe('docs draw.io off', () => {
  test.skip(!!DRAWIO_URL, 'draw.io is on in this run');

  test('the editor shows no diagram button', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), { title: uniq('Plan') });

    const config = await page.request.get(app('/api/v1/auth/config'));
    expect((await config.json()).drawioUrl ?? null).toBeNull();

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    await page.getByTestId('kn-doc-page-write-button').click();
    await expect(page.getByTestId('kn-doc-editor-tool-reference')).toBeVisible();
    await expect(page.getByTestId('kn-doc-diagram-button')).toHaveCount(0);
  });
});

const DRAWIO_SKIP =
  'set KANOP_E2E_DRAWIO=1 with docker/compose.drawio.yml running (or KANOP_E2E_DRAWIO_FAKE=1)';

test.describe('docs draw.io without the doc-diagrams app', () => {
  test.skip(!DRAWIO_URL, DRAWIO_SKIP);

  test('the editor shows no diagram button and the server refuses diagrams', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), { title: uniq('Plan') });
    const config = await page.request.get(app('/api/v1/auth/config'));
    expect((await config.json()).drawioUrl).toBe(DRAWIO_URL);
    const diagrams = await owner.api.get<{ enabled: boolean }>(
      `/api/v1/projects/${project.id}/apps/doc-diagrams`,
    );
    expect(diagrams.enabled).toBe(false);

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    await page.getByTestId('kn-doc-page-write-button').click();
    await expect(page.getByTestId('kn-doc-editor-tool-reference')).toBeVisible();
    await expect(page.getByTestId('kn-doc-diagram-button')).toHaveCount(0);

    await expect(
      owner.api.upload(`${pages(project.id)}/${doc.id}/attachments`, {
        kind: 'DRAWIO',
        file: { name: 'flow.drawio.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') },
      }),
    ).rejects.toThrow(/409.*APP_DISABLED/);
  });
});

test.describe('docs draw.io editor', () => {
  test.skip(!DRAWIO_URL, DRAWIO_SKIP);

  test.beforeEach(async ({ page }) => {
    if (FAKE) {
      await fakeDrawio(page, DRAWIO_URL);
    }
  });

  const editor = (page: Page): FrameLocator => page.frameLocator('[data-testid="kn-drawio-frame"]');

  async function saveAndExit(page: Page, added: boolean) {
    const frame = editor(page);
    // Clicks in a frame land where it was when they started: wait for the dialog to stop sliding in.
    await expect(page.locator('tui-dialog.tui-enter')).toHaveCount(0);
    if (FAKE) {
      await expect(frame.getByTestId('fake-state')).toHaveText(
        added ? /^loaded diagram \d+$/ : 'loaded new 0',
      );
      await frame.getByTestId('fake-add').click();
      await expect(frame.getByTestId('fake-state')).toHaveText(/^shapes \d+$/);
      await frame.getByTestId('fake-save-exit').click();
    } else {
      await frame.getByRole('button', { name: /save & exit/i }).click({ timeout: 60_000 });
    }
  }

  test('a writer draws a diagram, it is inserted and shown, and editing it replaces it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const apps = `/api/v1/projects/${project.id}/apps/doc-diagrams`;
    await owner.api.post(`${apps}/enable`);
    const doc = await owner.api.post<DocPage>(pages(project.id), {
      title: uniq('Flows'),
      body: 'The flow:',
    });
    const list = () => owner.api.get<DocAttachment[]>(`${pages(project.id)}/${doc.id}/attachments`);

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    await openSourceEditor(page);
    const source = page.getByTestId('kn-doc-editor-source');
    await source.press('End');
    await page.getByTestId('kn-doc-diagram-button').click();
    await expect(dialog(page)).toContainText('diagram-1.drawio.svg');

    // A message of Kanop's own origin (not the editor frame) is ignored: nothing is stored.
    await page.evaluate(() => {
      window.postMessage(JSON.stringify({ event: 'save', exit: true }), '*');
      window.postMessage(
        JSON.stringify({ event: 'export', data: `data:image/svg+xml;base64,${btoa('<svg/>')}` }),
        '*',
      );
    });
    await saveAndExit(page, false);
    await expect(
      notification(page, 'diagram-1.drawio.svg saved and inserted at the cursor.'),
    ).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    const [diagram, ...others] = await list();
    expect(others).toEqual([]);
    expect(diagram.kind).toBe('DRAWIO');
    expect(diagram.name).toBe('diagram-1.drawio.svg');
    await expect(source).toHaveValue(
      `The flow:\n\n![diagram-1.drawio.svg](attachment:${diagram.id})\n`,
    );
    const preview = page.getByTestId('kn-doc-editor-preview').locator('img');
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    await expect(page.getByTestId(`kn-doc-attachment-${diagram.id}`)).toBeVisible();
    await page.getByTestId('kn-doc-page-save-button').click();
    await expect(page.getByTestId('kn-doc-page-body').locator('img')).toHaveAttribute(
      'alt',
      'diagram-1.drawio.svg',
    );

    await openSourceEditor(page);
    await page.getByTestId('kn-doc-diagram-button').click();
    await page.getByTestId(`kn-doc-diagram-edit-${diagram.id}`).click();
    await saveAndExit(page, true);
    await expect(notification(page, 'diagram-1.drawio.svg saved.')).toBeVisible();
    const [edited, ...more] = await list();
    expect(more).toEqual([]);
    expect(edited.id).toBe(diagram.id);
    if (FAKE) {
      expect(edited.size).toBeGreaterThan(diagram.size);
    }
    await expect(source).toHaveValue(
      `The flow:\n\n![diagram-1.drawio.svg](attachment:${diagram.id})\n`,
    );

    // From the page itself: the diagram opens in draw.io and the body stays as it was.
    await page.getByTestId('kn-doc-page-save-button').click();
    const drawingButton = page.getByTestId(`kn-markdown-drawing-edit-${diagram.id}`);
    await expect(drawingButton).toBeVisible();
    await expectClearOfDiagram(drawingButton, page.getByTestId('kn-doc-page-body').locator('img'));
    await drawingButton.click();
    await saveAndExit(page, true);
    await expect(dialog(page)).toHaveCount(0);
    const [again] = await list();
    if (FAKE) {
      expect(again.size).toBeGreaterThan(edited.size);
    }
    const saved = await owner.api.get<DocPage>(`${pages(project.id)}/${doc.id}`);
    expect(saved.body).toBe(`The flow:\n\n![diagram-1.drawio.svg](attachment:${diagram.id})\n`);
  });
});
