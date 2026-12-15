// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page, TestProject, app, dialog, expect, openAs, test, uniq } from './fixtures';

const featuresUrl = (project: TestProject) => `/projects/${project.id}/features`;
const featureRow = (page: Page, uid: number) => page.getByTestId(`kn-feature-row-${uid}`);
const detail = (page: Page) => page.getByTestId('kn-feature-detail');
const names = (page: Page) =>
  page.getByTestId('kn-feature-list').getByTestId('kn-feature-row-name');

async function dragNote(page: Page, note: Locator, target: Locator) {
  const from = (await note.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 - 20, from.y + from.height / 2, { steps: 5 });
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
  await page.mouse.move(to.x + to.width / 4, to.y + to.height / 2, { steps: 20 });
  await page.mouse.up();
}

test.describe('features window', () => {
  test('Escape closes the feature details, and at 375 px every tab is reachable', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);
    await openAs(page, owner.api, featuresUrl(project));
    const open = page.getByTestId(`kn-feature-row-${feature.uid}-open`);
    await open.click();
    await expect(detail(page)).toBeVisible();
    await detail(page).getByTestId('kn-feature-detail-name-input').focus();
    await page.keyboard.press('Escape');
    await expect(detail(page)).toHaveCount(0);
    await expect(open).toBeFocused();

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(app(`${featuresUrl(project)}?feature=${feature.id}`));
    await expect(detail(page)).toBeVisible();
    const tabs = detail(page).getByTestId('kn-feature-detail-tabs');
    const bar = (await tabs.boundingBox())!;
    for (const tab of await tabs.getByRole('tab').all()) {
      const box = (await tab.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width + 1);
    }
    await detail(page).getByRole('button', { name: 'More' }).click();
    await page.locator('tui-dropdown').getByTestId('kn-feature-detail-tab-history').click();
    await expect(detail(page).getByRole('tabpanel', { name: 'History' })).toBeVisible();
  });

  test('the Product Owner creates, edits, completes and deletes a feature', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const name = uniq('feat');
    const renamed = uniq('feat-renamed');
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-project-features-tab').click();

    await expect(page.getByTestId('kn-feature-list-empty')).toBeVisible();
    await page.getByTestId('kn-project-features-create-button').click();
    await page.getByTestId('kn-feature-dialog-name-input').fill(name);
    await page.getByTestId('kn-feature-dialog-submit-button').click();
    const note = page.getByTestId('kn-feature-list').getByRole('listitem').first();
    await expect(note.getByTestId('kn-feature-row-name')).toHaveText(name);
    await expect(note.getByTestId('kn-feature-row-state')).toHaveText('To do');
    await expect(page.getByTestId('kn-project-features-title')).toContainText('(1)');

    await note.getByRole('button', { name }).click();
    await expect(detail(page)).toBeVisible();
    await detail(page).getByTestId('kn-feature-detail-name-input').fill(renamed);
    await detail(page).getByTestId('kn-feature-detail-save-button').click();
    await expect(note.getByTestId('kn-feature-row-name')).toHaveText(renamed);

    await detail(page).getByTestId('kn-feature-detail-done-button').click();
    await expect(note.getByTestId('kn-feature-row-state')).toHaveText('Done');
    await detail(page).getByTestId('kn-feature-detail-reopen-button').click();
    await expect(note.getByTestId('kn-feature-row-state')).toHaveText('To do');

    await detail(page).getByTestId('kn-feature-detail-tab-history').click();
    await expect(detail(page).getByTestId('kn-item-history-text').first()).toBeVisible();

    await detail(page).getByTestId('kn-feature-detail-delete-button').click();
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('kn-feature-list-empty')).toBeVisible();
    await expect(detail(page)).toHaveCount(0);
  });

  test('a duplicate feature name is refused', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);
    await openAs(page, owner.api, featuresUrl(project));

    await page.getByTestId('kn-project-features-create-button').click();
    await page.getByTestId('kn-feature-dialog-name-input').fill(feature.name);
    await page.getByTestId('kn-feature-dialog-submit-button').click();
    await expect(page.getByText('A feature with this name already exists.').first()).toBeVisible();
  });

  test('features are reordered with the keyboard buttons and by dragging their note', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const [a, b, c] = [
      await owner.api.createFeature(project.id, uniq('fa')),
      await owner.api.createFeature(project.id, uniq('fb')),
      await owner.api.createFeature(project.id, uniq('fc')),
    ];
    await openAs(page, owner.api, featuresUrl(project));
    await expect(names(page)).toHaveText([a.name, b.name, c.name]);

    await featureRow(page, c.uid).hover();
    const up = page.getByTestId(`kn-feature-row-${c.uid}-up`);
    await up.focus();
    const keyed = page.waitForResponse((response) => response.url().endsWith('/rank'));
    await page.keyboard.press('Enter');
    await keyed;
    await expect(names(page)).toHaveText([a.name, c.name, b.name]);
    await expect(page.getByTestId('kn-feature-list-announcer')).toContainText(c.name);

    const ranked = page.waitForResponse((response) => response.url().endsWith('/rank'));
    await dragNote(
      page,
      page.getByTestId(`kn-feature-row-${b.uid}-handle`),
      page.getByTestId(`kn-feature-row-${a.uid}-handle`),
    );
    await ranked;
    await expect(names(page)).toHaveText([b.name, a.name, c.name]);

    await page.reload();
    await expect(names(page)).toHaveText([b.name, a.name, c.name]);
  });

  test('a feature with open stories cannot be marked done, and lists its stories', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);
    const story = await owner.api.createStory(project.id, { featureId: feature.id });
    await openAs(page, owner.api, featuresUrl(project));

    await expect(featureRow(page, feature.uid).getByTestId('kn-feature-row-count')).toHaveText(
      '0/1',
    );
    await page.getByTestId(`kn-feature-row-${feature.uid}-open`).click();
    await detail(page).getByTestId('kn-feature-detail-done-button').click();
    await expect(
      page.getByText('Every story of the feature must be done first.').first(),
    ).toBeVisible();
    await expect(featureRow(page, feature.uid).getByTestId('kn-feature-row-state')).toHaveText(
      'To do',
    );

    await detail(page).getByTestId('kn-feature-detail-tab-stories').click();
    await expect(detail(page).getByTestId(`kn-feature-story-${story.uid}`)).toContainText(
      story.name,
    );
    await expect(page).toHaveURL(new RegExp(`feature=${feature.id}&tab=stories`));
  });

  test('the list display shows one row per feature and is remembered', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);
    await openAs(page, owner.api, featuresUrl(project));
    await expect(featureRow(page, feature.uid).locator('kn-feature-note')).toHaveCount(1);
    await page.getByTestId('kn-project-features-mode-list').click();
    await expect(featureRow(page, feature.uid).locator('kn-feature-note')).toHaveCount(0);
    await page.reload();
    await expect(featureRow(page, feature.uid)).toBeVisible();
    await expect(featureRow(page, feature.uid).locator('kn-feature-note')).toHaveCount(0);
  });

  test('the list rows show the tags and keep type, state and progress in line; a long feature leaves the backlog tags room', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await api.createTags(project.id, ['ux', 'payments-provider', 'observability']);
    const long = await api.createFeature(
      project.id,
      'A feature with a really long name that would take the whole row',
      { tags: ['ux'] },
    );
    const short = await api.createFeature(project.id, 'Short', { type: 'ENABLER' });
    await api.readyStory(project.id, {
      featureId: long.id,
      tags: ['ux', 'payments-provider', 'observability'],
    });
    await page.setViewportSize({ width: 1920, height: 900 });

    await openAs(page, api, featuresUrl(project));
    await page.getByTestId('kn-project-features-mode-list').click();
    await expect(page.getByTestId(`kn-feature-row-${long.uid}-tags`)).toContainText('ux');
    const lefts = (id: string) =>
      page
        .getByTestId('kn-feature-list')
        .getByTestId(id)
        .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().x)));
    const columnsLineUp = async () => {
      for (const id of ['kn-feature-row-type', 'kn-feature-row-state', 'kn-feature-row-count']) {
        const xs = await lefts(id);
        expect(xs, id).toHaveLength(2);
        expect(new Set(xs).size, id).toBe(1);
      }
    };
    await columnsLineUp();

    // At 1280 px the long name keeps the priority: while it is cut, its tag takes no room.
    await page.setViewportSize({ width: 1280, height: 900 });
    const longName = featureRow(page, long.uid).getByTestId('kn-feature-row-name');
    const longTags = page.getByTestId(`kn-feature-row-${long.uid}-tags`);
    await expect
      .poll(async () => {
        const cut = await longName.evaluate((name) => name.scrollWidth > name.clientWidth);
        return cut ? (await longTags.boundingBox())?.width : 0;
      })
      .toBe(0);
    await page.setViewportSize({ width: 1920, height: 900 });

    const up = page.getByTestId(`kn-feature-row-${short.uid}-up`);
    const moveButtons = featureRow(page, short.uid).locator('.actions');
    await page.mouse.move(0, 0);
    await expect(moveButtons).toHaveCSS('opacity', '0');
    await featureRow(page, short.uid).hover();
    await expect(moveButtons).toHaveCSS('opacity', '1');
    await page.mouse.move(0, 0);
    await up.focus();
    await expect(moveButtons).toHaveCSS('opacity', '1');

    await page.setViewportSize({ width: 375, height: 800 });
    await columnsLineUp();
    for (const uid of [long.uid, short.uid]) {
      const row = featureRow(page, uid);
      const handle = (await row.locator('.handle').boundingBox())!;
      const name = (await row.getByTestId('kn-feature-row-name').boundingBox())!;
      const actions = (await row.getByTestId(`kn-feature-row-${uid}-up`).boundingBox())!;
      expect(Math.abs(name.y + name.height / 2 - (handle.y + handle.height / 2))).toBeLessThan(4);
      expect(name.x + name.width).toBeLessThanOrEqual(actions.x);
    }

    await page.setViewportSize({ width: 1920, height: 900 });
    await openAs(page, api, `/projects/${project.id}/backlog?view=all`);
    await page.getByTestId('kn-project-backlog-mode-list').click();
    const chip = (await page.locator('kn-story-note kn-feature-chip').boundingBox())!;
    const tags = (await page.locator('kn-story-note kn-note-tags').boundingBox())!;
    expect(chip.width).toBeLessThanOrEqual(256.5);
    expect(tags.width).toBeGreaterThan(150);
  });
});
