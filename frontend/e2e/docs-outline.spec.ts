// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import { Api, expect, openAs, test, uniq } from './fixtures';

interface DocPage {
  id: number;
}

const filler = (words: number) => Array.from({ length: words }, (_, i) => `word${i}`).join(' ');
const section = (heading: string) => `${heading}\n\n${filler(400)}\n\n${filler(400)}`;
const LONG_BODY = [
  'Intro text.',
  section('## Setup'),
  section('## Usage'),
  section('### Tips'),
  section('## Limits'),
].join('\n\n');

function createPage(api: Api, projectId: number, body: string): Promise<DocPage> {
  return api.post<DocPage>(`/api/v1/projects/${projectId}/docs/pages`, {
    title: uniq('Guide'),
    body,
  });
}

/** Distance from the viewport top to a heading of the page. */
const headingTop = (page: Page, id: string) =>
  page.locator(`#kn-md-${id}`).evaluate((heading) => heading.getBoundingClientRect().top);

test.describe('docs outline', () => {
  test('tree on the left, sections on the right; a click scrolls and sets the anchor', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, LONG_BODY);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);

    const tree = page.getByTestId('kn-project-docs-tree-panel');
    const content = page.getByTestId('kn-project-docs-content');
    const outline = page.getByRole('navigation', { name: 'On this page' });
    await expect(outline.getByRole('link')).toHaveText(['Setup', 'Usage', 'Tips', 'Limits']);
    const [treeBox, contentBox, outlineBox] = await Promise.all([
      tree.boundingBox(),
      content.boundingBox(),
      outline.boundingBox(),
    ]);
    expect(treeBox!.x).toBeLessThan(contentBox!.x);
    expect(outlineBox!.x).toBeGreaterThan(contentBox!.x + contentBox!.width - 1);
    await expect(outline.getByRole('link', { name: 'Setup' })).toHaveAttribute(
      'aria-current',
      'location',
    );

    await outline.getByRole('link', { name: 'Usage' }).click();
    await expect(page).toHaveURL(new RegExp(`/docs/${doc.id}#usage$`));
    await expect.poll(() => headingTop(page, 'usage')).toBeLessThan(120);
    await expect(outline.getByRole('link', { name: 'Usage' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    // The outline stays in view while the page scrolls.
    expect((await outline.boundingBox())!.y).toBeGreaterThanOrEqual(0);

    await page.locator('#kn-md-tips').evaluate((heading) => heading.scrollIntoView());
    await expect(outline.getByRole('link', { name: 'Tips' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    await page.mouse.wheel(0, 100_000);
    await expect(outline.getByRole('link', { name: 'Limits' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });

  test('the text fills the column up to the outline, at the right edge, on wide screens', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, LONG_BODY);
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);

    const docs = page.getByTestId('kn-project-docs-page');
    const content = page.getByTestId('kn-project-docs-content');
    const outline = page.getByTestId('kn-project-docs-outline-panel');
    const paragraph = page.getByTestId('kn-doc-page-body').locator('p').nth(1);
    for (const width of [1920, 2560, 3440, 5120]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(outline).toBeVisible();
      await expect(async () => {
        const [docsBox, contentBox, outlineBox, textBox] = await Promise.all(
          [docs, content, outline, paragraph].map((locator) => locator.boundingBox()),
        );
        expect(outlineBox!.x + outlineBox!.width).toBeCloseTo(docsBox!.x + docsBox!.width, -1);
        // No band between the text and the outline: only the grid gap.
        expect(outlineBox!.x - (contentBox!.x + contentBox!.width)).toBeLessThan(40);
        expect(textBox!.width).toBeCloseTo(contentBox!.width, -1);
      }).toPass();
      // Long lines get more spacing; the comment box keeps a field's width.
      const lineHeight = await paragraph.evaluate((p) => {
        const style = getComputedStyle(p);
        return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
      });
      expect(lineHeight).toBeCloseTo(width >= 2560 ? 1.8 : 1.5, 1);
      expect(
        (await page.getByTestId('kn-comment-thread-form').boundingBox())!.width,
      ).toBeLessThanOrEqual(640);
    }
  });

  test('at 1280 and 768 px nothing overflows the window', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, LONG_BODY);
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);

    for (const width of [1280, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByTestId('kn-project-docs-outline-button')).toBeVisible();
      await expect(page.getByTestId('kn-project-docs-outline-panel')).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
    }
  });

  test('an address with an anchor opens the page on that section', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, LONG_BODY);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}#tips`);

    await expect(page.locator('#kn-md-tips')).toBeInViewport();
    await expect.poll(() => headingTop(page, 'tips')).toBeLessThan(120);
    await expect(
      page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Tips' }),
    ).toHaveAttribute('aria-current', 'location');
  });

  test('below 1440 px the sections open from a header button', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, LONG_BODY);
    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);

    await expect(page.getByTestId('kn-doc-page-body')).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-outline-panel')).toHaveCount(0);
    const button = page.getByTestId('kn-project-docs-outline-button');
    await button.click();
    const menu = page.getByTestId('kn-doc-outline-menu');
    await expect(menu.getByRole('option')).toHaveText(['Setup', 'Usage', 'Tips', 'Limits']);
    await menu.getByRole('option', { name: 'Limits' }).click();
    await expect(menu).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/docs/${doc.id}#limits$`));
    await expect(page.locator('#kn-md-limits')).toBeInViewport();
    // Reading goes on from the section, not from the button far above.
    await expect(page.locator('#kn-md-limits')).toBeFocused();
  });

  test('a page with fewer than two sections has no outline', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, `## Only\n\n${filler(50)}`);
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);

    await expect(page.getByTestId('kn-doc-page-body')).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-tree-panel')).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-outline-panel')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-docs-outline-button')).toHaveCount(0);
  });
});
