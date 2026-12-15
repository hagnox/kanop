// SPDX-License-Identifier: AGPL-3.0-only
import { Locator } from '@playwright/test';
import { Api, expect, openAs, test, uniq } from './fixtures';
import { enterWriteMode, openSourceEditor, sideBySideEditor } from './doc-modes';

interface DocPage {
  id: number;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;
const pageUrl = (projectId: number, pageId: number) => `/projects/${projectId}/docs/${pageId}`;

function createPage(api: Api, projectId: number, title: string, body = ''): Promise<DocPage> {
  return api.post<DocPage>(pages(projectId), { title, body });
}

const FLOWCHART =
  '```mermaid\nflowchart TD\n  Idea[New idea] --> Story[Story]\n  Story --> Done[Done]\n```';
const BROKEN = 'flowchart TD\n  Idea -->';

/** The diagram image once its blob has loaded, with its natural and shown widths. */
async function loadedImage(within: Locator) {
  const image = within.locator('figure.kn-md-diagram > img');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0);
  const size = await image.evaluate((img: HTMLImageElement) => ({
    natural: img.naturalWidth,
    shown: img.getBoundingClientRect().width,
  }));
  return { image, ...size };
}

async function src(image: Locator): Promise<string> {
  return (await image.getAttribute('src'))!;
}

test.describe('docs diagrams', () => {
  test('a flowchart is drawn at its own size in the preview and after the save', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await createPage(owner.api, project.id, uniq('Flow'));

    await sideBySideEditor(page);
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    await page.getByTestId('kn-doc-page-write-button').click();
    const source = page.getByTestId('kn-doc-editor-source');
    await source.fill(`Our flow:\n\n${FLOWCHART}`);
    const preview = await loadedImage(page.getByTestId('kn-doc-editor-preview'));
    expect(preview.shown).toBeCloseTo(preview.natural, 0);
    await expect(preview.image).toHaveAccessibleName('Flowchart');

    await page.getByTestId('kn-doc-page-save-button').click();
    const body = page.getByTestId('kn-doc-page-body');
    const saved = await loadedImage(body);
    expect(saved.shown).toBeCloseTo(saved.natural, 0);
    await expect(body.locator('pre')).toHaveCount(0);
    await expect(body.getByTestId('kn-diagram-error')).toHaveCount(0);
  });

  test('a diagram wider than the text fades at the edge where it goes on, in both modes', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const steps = Array.from(
      { length: 12 },
      (_, i) => `  S${i}[Step ${i} of a long flow] --> S${i + 1}`,
    ).join('\n');
    const doc = await createPage(
      owner.api,
      project.id,
      uniq('Wide'),
      `## Flow\n\n\`\`\`mermaid\nflowchart LR\n${steps}\n\`\`\`\n\nAfter.`,
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');

    for (const mode of ['read', 'write']) {
      if (mode === 'write') {
        await enterWriteMode(page);
      }
      await loadedImage(body);
      const figure = body.locator('figure.kn-md-diagram');
      await expect(figure).toHaveClass(/kn-md-wide_hidden-end/);
      await expect(figure).not.toHaveClass(/kn-md-wide_hidden-start/);
      expect(await figure.evaluate((f) => getComputedStyle(f).maskImage)).toContain('gradient');

      await figure.evaluate((f) => f.scrollTo({ left: f.scrollWidth }));
      await expect(figure).toHaveClass(/kn-md-wide_hidden-start/);
      await expect(figure).not.toHaveClass(/kn-md-wide_hidden-end/);
      await figure.evaluate((f) => f.scrollTo({ left: 0 }));
      await expect(figure).toHaveClass(/kn-md-wide_hidden-end/);
    }
  });

  test('a block that does not parse shows an error notice and its source', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await createPage(
      owner.api,
      project.id,
      uniq('Broken'),
      `Before.\n\n\`\`\`mermaid\n${BROKEN}\n\`\`\`\n\n${FLOWCHART}\n\nAfter.`,
    );

    await sideBySideEditor(page);
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    await expectBroken(body);
    await loadedImage(body);
    await expect(body.getByText('After.')).toBeVisible();

    await openSourceEditor(page);
    await expectBroken(page.getByTestId('kn-doc-editor-preview'));
  });

  test('the diagram is drawn again when the theme switches', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await createPage(owner.api, project.id, uniq('Themed'), FLOWCHART);

    await page.emulateMedia({ colorScheme: 'light' });
    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    const image = (await loadedImage(body)).image;
    const light = await src(image);
    const lightPixels = await image.screenshot({ omitBackground: true });

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');
    await expect(image).not.toHaveAttribute('src', light);
    await loadedImage(body);
    expect((await image.screenshot({ omitBackground: true })).equals(lightPixels)).toBe(false);

    await page.emulateMedia({ colorScheme: 'light' });
    await expect(image).toHaveAttribute('src', light);
  });

  test('a diagram wider than the page scrolls sideways from the keyboard', async ({
    page,
    newUser,
  }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    const owner = await newUser();
    const project = await owner.api.createProject();
    const steps = Array.from({ length: 14 }, (_, i) => `S${i}[Step number ${i}]`).join(' --> ');
    const doc = await createPage(
      owner.api,
      project.id,
      uniq('Wide'),
      `\`\`\`mermaid\nflowchart LR\n  ${steps}\n\`\`\``,
    );

    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    const { natural, shown } = await loadedImage(body);
    expect(shown).toBeCloseTo(natural, 0);
    const figure = body.getByRole('region', { name: 'Wide diagram, scroll sideways' });
    await expect(figure).toHaveAttribute('tabindex', '0');
    await figure.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => figure.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await page.keyboard.press('End');
    await expect
      .poll(() => figure.evaluate((e) => e.scrollWidth - e.clientWidth - e.scrollLeft))
      .toBeLessThan(1);
    await page.keyboard.press('Home');
    await expect.poll(() => figure.evaluate((element) => element.scrollLeft)).toBe(0);
    const box = (await figure.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(768);
  });

  test('mermaid draws in a sandboxed frame, never in the application document', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await createPage(owner.api, project.id, uniq('Isolated'), FLOWCHART);
    // The frame is closed once the page's diagrams are drawn: record it while it lives.
    await page.addInitScript(() => {
      new MutationObserver((records) => {
        for (const node of records.flatMap((record) => [...record.addedNodes])) {
          if (node instanceof HTMLIFrameElement && node.dataset['testid'] === 'kn-mermaid-frame') {
            document.documentElement.dataset['knSandbox'] = node.getAttribute('sandbox') ?? '';
          }
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.route('**/mermaid/frame.js', async (route) => {
      const original = await (await route.fetch()).text();
      await route.fulfill({
        contentType: 'text/javascript',
        body: `console.log('frame origin: ' + origin);\n${original}`,
      });
    });
    const origins: string[] = [];
    page.on('console', (message) => {
      if (message.text().startsWith('frame origin: ')) {
        origins.push(message.text());
      }
    });

    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    await loadedImage(page.getByTestId('kn-doc-page-body'));
    await expect(page.getByTestId('kn-mermaid-frame')).toHaveCount(0);
    expect(
      await page.evaluate(() => ({
        sandbox: document.documentElement.dataset['knSandbox'],
        mermaid: 'mermaid' in window,
        drawn: document.querySelectorAll('[id^="kn-mermaid-"], [id^="dkn-mermaid-"]').length,
        scripts: [...document.scripts].filter((script) => script.src.includes('mermaid')).length,
      })),
    ).toEqual({ sandbox: 'allow-scripts', mermaid: false, drawn: 0, scripts: 0 });
    // An opaque origin: the frame can read neither the application's storage nor its cookies.
    expect(origins).toEqual(['frame origin: null']);
  });

  test('a diagram that never finishes shows its source with a notice; the page and the next diagram go on', async ({
    page,
    newUser,
  }) => {
    test.slow();
    const owner = await newUser();
    const project = await owner.api.createProject();
    const forever = 'flowchart TD\n  Forever --> Again';
    const doc = await createPage(
      owner.api,
      project.id,
      uniq('Hang'),
      `\`\`\`mermaid\n${forever}\n\`\`\`\n\n${FLOWCHART}`,
    );
    // Stands for a drawing that never ends: the frame keeps working on this source, in steps, and
    // never answers. An endless loop without steps would hold a frame sharing the page's process.
    await page.route('**/mermaid/frame.js', async (route) => {
      const original = await (await route.fetch()).text();
      const hang =
        "addEventListener('message', function (event) {" +
        "  if (!String(event.data && event.data.source).includes('Forever')) return;" +
        '  event.stopImmediatePropagation();' +
        '  setInterval(function () { const end = Date.now() + 40; while (Date.now() < end) {} }, 0);' +
        '});\n';
      await route.fulfill({ contentType: 'text/javascript', body: hang + original });
    });

    await openAs(page, owner.api, pageUrl(project.id, doc.id));
    const body = page.getByTestId('kn-doc-page-body');
    const failed = body.locator('.kn-md-diagram-failed');
    await expect(failed.getByTestId('kn-diagram-error')).toContainText(
      'This diagram took too long to draw',
      { timeout: 30_000 },
    );
    await expect(failed.locator('pre > code')).toHaveText(`${forever}\n`);
    await loadedImage(body);
    // The stopped frame no longer holds the page.
    const start = Date.now();
    await page.evaluate(() => document.title);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

async function expectBroken(within: Locator) {
  const failed = within.locator('.kn-md-diagram-failed');
  await expect(failed.getByTestId('kn-diagram-error')).toContainText(
    'This diagram could not be drawn',
  );
  await expect(failed.locator('pre > code')).toHaveText(`${BROKEN}\n`);
}
