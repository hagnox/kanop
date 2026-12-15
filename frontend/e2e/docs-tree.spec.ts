// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page } from '@playwright/test';
import { Api, app, dialog, expect, openAs, pickOption, test, uniq } from './fixtures';

interface Node {
  id: number;
  uid: number;
  reference: string;
  title: string;
  parentId: number | null;
  rank: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;

async function createPage(
  api: Api,
  projectId: number,
  title: string,
  parentId: number | null = null,
): Promise<Node> {
  return api.post<Node>(pages(projectId), { title, parentId });
}

const row = (page: Page, node: Pick<Node, 'uid'>): Locator =>
  page.getByTestId(`kn-doc-tree-row-${node.uid}`);

/** Opens the page's menu and picks an entry. */
async function menu(page: Page, node: Pick<Node, 'uid'>, action: string) {
  await row(page, node).hover();
  await page.getByTestId(`kn-doc-tree-menu-${node.uid}`).click();
  await page.getByTestId(`kn-doc-tree-${action}-${node.uid}`).click();
}

/** Drags a row by steps and releases it over the middle of another one (= under it). */
async function dragInto(page: Page, source: Locator, target: Locator) {
  const from = (await source.boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + from.height / 2 + 10, { steps: 5 });
  const to = (await target.boundingBox())!;
  await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 20 });
  await expect(target).toHaveClass(/row_inside/);
  await page.mouse.up();
}

test.describe('docs tree', () => {
  test('a team member creates, renames, moves and deletes pages', async ({ page, newUser }) => {
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);

    await openAs(page, tm.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-project-docs-tab').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/docs$`));
    await expect(page.getByTestId('kn-docs-home-empty')).toBeVisible();

    const guide = uniq('Guide');
    await page.getByTestId('kn-docs-home-create-button').click();
    await dialog(page).getByTestId('kn-doc-title-input').fill(guide);
    await dialog(page).getByTestId('kn-doc-title-input').press('Enter');
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText(guide);
    const [first] = await tm.api.get<Node[]>(pages(project.id));
    const firstPath = new RegExp(`/projects/${project.pkey}/docs/${first.id}$`);
    await expect(page).toHaveURL(firstPath);
    await expect(page.getByTestId(`kn-doc-tree-link-${first.uid}`)).toHaveAttribute(
      'href',
      firstPath,
    );

    await menu(page, first, 'create');
    await dialog(page).getByTestId('kn-doc-title-input').fill('Install');
    await dialog(page).getByTestId('kn-doc-title-submit-button').click();
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Install');
    const install = (await tm.api.get<Node[]>(pages(project.id))).find(
      (node) => node.title === 'Install',
    )!;
    expect(install.parentId).toBe(first.id);
    await expect(row(page, install)).toBeVisible();

    await menu(page, install, 'rename');
    await dialog(page).getByTestId('kn-doc-title-input').fill('Setup');
    await dialog(page).getByTestId('kn-doc-title-submit-button').click();
    await expect(page.getByTestId(`kn-doc-tree-title-${install.uid}`)).toHaveText('Setup');

    // Keyboard path: "Move to" the top level, first.
    await menu(page, install, 'moveTo');
    await pickOption(page, 'kn-doc-move-parent-select', 'Top level');
    await pickOption(page, 'kn-doc-move-position-select', 'First');
    await dialog(page).getByTestId('kn-doc-move-submit-button').click();
    await expect
      .poll(async () =>
        (await tm.api.get<Node[]>(pages(project.id))).map((node) => [node.title, node.parentId]),
      )
      .toEqual([
        ['Setup', null],
        [guide, null],
      ]);

    // Mouse path: drag Setup back into the guide, once the closing dialog no longer covers the tree.
    await expect(dialog(page)).toHaveCount(0);
    await dragInto(page, row(page, install), row(page, first));
    await expect
      .poll(
        async () =>
          (await tm.api.get<Node[]>(pages(project.id))).find((node) => node.id === install.id)
            ?.parentId,
      )
      .toBe(first.id);

    await menu(page, first, 'delete');
    await expect(dialog(page)).toContainText(first.reference);
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(page.getByTestId('kn-docs-home-empty')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/docs$`));
    expect(await tm.api.get<Node[]>(pages(project.id))).toEqual([]);
  });

  test('the tree keeps its open pages per project after a reload', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const guide = await createPage(owner.api, project.id, 'Guide');
    const usage = await createPage(owner.api, project.id, 'Usage', guide.id);
    const notes = await createPage(owner.api, project.id, 'Notes');
    const minutes = await createPage(owner.api, project.id, 'Minutes', notes.id);
    await openAs(page, owner.api, `/projects/${project.id}/docs/${guide.id}`);
    await expect(row(page, usage)).toBeVisible();
    await expect(row(page, minutes)).toBeHidden();

    await row(page, notes).locator('xpath=..').locator('button').first().click();
    await expect(row(page, minutes)).toBeVisible();
    await row(page, guide).locator('xpath=..').locator('button').first().click();
    await expect(row(page, usage)).toBeHidden();
    await page.reload();
    await expect(row(page, minutes)).toBeVisible();
    // The open page unfolds again on load.
    await expect(row(page, usage)).toBeVisible();
  });

  test('opening the docs opens the first page, the tree at the start of the row', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const guide = await createPage(owner.api, project.id, 'Guide');
    const install = await createPage(owner.api, project.id, 'Install', guide.id);
    const tips = await owner.api.post<Node>(pages(project.id), {
      title: 'Tips',
      parentId: install.id,
      body: Array.from({ length: 12 }, () => 'word '.repeat(60)).join('\n\n'),
    });
    await createPage(owner.api, project.id, 'Notes');

    await page.setViewportSize({ width: 1920, height: 1000 });
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-project-docs-tab').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/docs/${guide.id}$`));
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Guide');
    await expect(page.getByTestId('kn-docs-home-empty')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));

    await openAs(page, owner.api, `/projects/${project.id}/docs/${tips.id}`);
    await expect(row(page, tips)).toHaveClass(/row_selected/);
    const panel = page.getByTestId('kn-project-docs-tree-panel');
    const content = page.getByTestId('kn-project-docs-content');
    const panelBox = (await panel.boundingBox())!;
    expect(panelBox.x).toBeLessThan((await content.boundingBox())!.x);
    expect(panelBox.width).toBeLessThanOrEqual(321);
    const main = (await page.locator('#kn-main').boundingBox())!;
    expect(panelBox.x - main.x).toBeLessThan(48);

    // The text fills the column next to the tree: no character cap.
    const paragraph = (await page
      .getByTestId('kn-doc-page-body')
      .locator('p')
      .first()
      .boundingBox())!;
    expect(paragraph.width).toBeCloseTo((await content.boundingBox())!.width, -1);
  });

  test('the tree names its chevrons, sets the open page apart and has room at 1280 px', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const guide = await createPage(owner.api, project.id, 'Guide');
    const install = await createPage(owner.api, project.id, 'Install', guide.id);
    const notes = await createPage(owner.api, project.id, 'Release notes of the payment service');

    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, owner.api, `/projects/${project.id}/docs/${notes.id}`);
    const panel = page.getByTestId('kn-project-docs-tree-panel');
    expect((await panel.boundingBox())!.width).toBeGreaterThanOrEqual(270);
    const title = page.getByTestId(`kn-doc-tree-title-${notes.uid}`);
    expect((await title.boundingBox())!.width).toBeGreaterThanOrEqual(150);

    const show = page.getByRole('button', { name: 'Show the sub-pages of Guide' });
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await show.click();
    const hide = page.getByRole('button', { name: 'Hide the sub-pages of Guide' });
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId(`kn-doc-tree-title-${install.uid}`)).toBeVisible();

    // The open page is not just a hovered row: its look differs from one under the pointer.
    await row(page, guide).hover();
    const look = (node: Pick<Node, 'uid'>) =>
      row(page, node).evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.backgroundColor, style.boxShadow, style.fontWeight].join(' | ');
      });
    await expect.poll(() => look(guide)).not.toBe('');
    expect(await look(notes)).not.toBe(await look(guide));
    await expect(page.getByTestId(`kn-doc-tree-link-${notes.uid}`)).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('the tree in the drawer indents its pages as the docked tree does', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const guide = await createPage(owner.api, project.id, 'Guide');
    const install = await createPage(owner.api, project.id, 'Install', guide.id);
    const notes = await createPage(owner.api, project.id, 'Notes');
    /** Where each row starts, from the edge of the tree's panel or drawer. */
    const offsets = (container: Locator) =>
      Promise.all(
        [guide, install, notes].map(async (node) => {
          const [rowBox, edge] = await Promise.all([
            container.getByTestId(`kn-doc-tree-row-${node.uid}`).boundingBox(),
            container.boundingBox(),
          ]);
          return Math.round(rowBox!.x - edge!.x);
        }),
      );

    await page.setViewportSize({ width: 1920, height: 1000 });
    await openAs(page, owner.api, `/projects/${project.id}/docs/${install.id}`);
    const docked = await offsets(page.getByTestId('kn-project-docs-tree-panel'));

    await page.setViewportSize({ width: 768, height: 1000 });
    await page.getByTestId('kn-project-docs-tree-button').click();
    const drawer = page.getByTestId('kn-project-docs-drawer');
    await expect(drawer.getByTestId(`kn-doc-tree-row-${install.uid}`)).toBeVisible();
    // The same steps, 0.5rem further in: the room of the chevron's focus ring at the screen edge.
    await expect(async () =>
      expect(await offsets(drawer)).toEqual(docked.map((offset) => offset + 8)),
    ).toPass();
  });

  test('a stakeholder and an archived project show no write action', async ({ page, newUser }) => {
    const owner = await newUser();
    const sh = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, sh.user.id, ['STAKEHOLDER']);
    const guide = await createPage(owner.api, project.id, 'Guide');

    await openAs(page, sh.api, `/projects/${project.id}/docs`);
    await expect(row(page, guide)).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-create-button')).toHaveCount(0);
    await expect(page.getByTestId(`kn-doc-tree-menu-${guide.uid}`)).toHaveCount(0);

    await owner.api.post(`/api/v1/projects/${project.id}/archive`);
    await openAs(page, owner.api, `/projects/${project.id}/docs`);
    await expect(page.getByTestId('kn-project-docs-archived-notice')).toBeVisible();
    await expect(row(page, guide)).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-create-button')).toHaveCount(0);
    await expect(page.getByTestId(`kn-doc-tree-menu-${guide.uid}`)).toHaveCount(0);
  });

  test("the tree follows another user's changes live", async ({ page, newUser }) => {
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const guide = await createPage(owner.api, project.id, 'Guide');

    await openAs(page, owner.api, `/projects/${project.id}/docs/${guide.id}`);
    await expect(row(page, guide)).toBeVisible();

    const notes = await createPage(tm.api, project.id, 'Notes');
    await expect(row(page, notes)).toBeVisible();
    await tm.api.post(`${pages(project.id)}/${notes.id}/move`, { parentId: null, rank: 1 });
    await expect(page.locator('[data-doc-row]').first()).toHaveAttribute(
      'data-page-id',
      String(notes.id),
    );
    await tm.api.delete(`${pages(project.id)}/${notes.id}`);
    await expect(row(page, notes)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(app(`projects/${project.pkey}/docs/${guide.id}`)));
  });
});
