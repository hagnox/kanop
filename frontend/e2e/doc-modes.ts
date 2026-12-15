// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

/** From read mode, the header's Edit button: section and diagram buttons appear. */
export async function enterWriteMode(page: Page) {
  await page.getByTestId('kn-doc-page-edit-button').click();
  await expect(page.getByTestId('kn-doc-page-done-button')).toBeVisible();
}

/** Write mode, from read mode or already in it. */
export async function ensureWriteMode(page: Page) {
  const edit = page.getByTestId('kn-doc-page-edit-button');
  const done = page.getByTestId('kn-doc-page-done-button');
  await expect(edit.or(done)).toBeVisible();
  if (await edit.isVisible()) {
    await enterWriteMode(page);
  }
}

/**
 * A screen wide enough for the editors' side-by-side preview: 900 px of editor, more than the
 * page column at 1280 px.
 */
export async function sideBySideEditor(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1000 });
}

/** The whole-page editor, from read mode or from write mode. */
export async function openSourceEditor(page: Page) {
  await ensureWriteMode(page);
  await page.getByTestId('kn-doc-page-source-button').click();
  await expect(page.getByTestId('kn-doc-editor-source')).toBeVisible();
}

/**
 * The edit button and the diagram it edits share no pixel: the button never hides a part of it.
 * Retried: a theme switch or a diagram drawn late renders the page again and mounts a new button.
 */
export async function expectClearOfDiagram(button: Locator, diagram: Locator) {
  await expect(async () => {
    const [a, b] = await Promise.all([button.boundingBox(), diagram.boundingBox()]);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    const apart =
      a!.x + a!.width <= b!.x ||
      b!.x + b!.width <= a!.x ||
      a!.y + a!.height <= b!.y ||
      b!.y + b!.height <= a!.y;
    expect(apart, `button ${JSON.stringify(a)} over diagram ${JSON.stringify(b)}`).toBe(true);
  }).toPass();
}
