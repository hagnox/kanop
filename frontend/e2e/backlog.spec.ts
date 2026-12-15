// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  Locator,
  Page,
  TestProject,
  dialog,
  expectReadableListRow,
  expect,
  notification,
  openAs,
  pickOption,
  shownTags,
  expectReadableTag,
  test,
  uniq,
  app,
} from './fixtures';

const backlogUrl = (project: TestProject) => `/projects/${project.id}/backlog`;
const storyRow = (page: Page, uid: number) => page.getByTestId(`kn-story-row-${uid}`);
const detail = (page: Page) => page.getByTestId('kn-story-detail');
const currentState = (page: Page) =>
  detail(page).getByTestId('kn-story-detail-state').locator('[aria-current="step"]');

const showView = (page: Page, view: 'sandbox' | 'backlog' | 'done' | 'all') =>
  page.getByTestId(`kn-project-backlog-view-${view}`).click();

async function dragBy(
  page: Page,
  handle: Locator,
  target: Locator,
  edge: 'top' | 'bottom' | 'before',
) {
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Story notes sit in a wrapping grid: "before" starts sideways and drops inside the target note.
  await page.mouse.move(edge === 'before' ? x - 10 : x, edge === 'before' ? y : y + 8, {
    steps: 5,
  });
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
  const [toX, toY] =
    edge === 'before'
      ? [to.x + to.width / 4, to.y + to.height / 2]
      : [to.x + 40, edge === 'top' ? to.y + 2 : to.y + to.height - 2];
  await page.mouse.move(toX, toY, { steps: 20 });
  await page.mouse.up();
}

async function storyNames(api: Api, project: TestProject, bucket: 'SANDBOX' | 'BACKLOG') {
  return (await api.listStories(project.id, bucket)).map((s) => s.name);
}

test.describe('stories', () => {
  test('team members and stakeholders create stories in the sandbox', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const sh = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    await owner.api.setRoles(project.id, sh.user.id, ['STAKEHOLDER']);

    const tmName = uniq('tm-story');
    await openAs(page, tm.api, backlogUrl(project));
    await page.getByTestId('kn-project-backlog-create-story-button').click();
    await page.getByTestId('kn-story-create-name-input').fill(tmName);
    await page.getByTestId('kn-story-create-submit-button').click();
    const row = page.getByTestId('kn-story-list-SANDBOX').getByRole('listitem');
    await expect(row.getByTestId('kn-story-row-name')).toHaveText(tmName);
    await expect(row.getByTestId('kn-story-row-state')).toHaveText('Suggested');
    await expect(page.getByTestId('kn-story-row-1-handle')).toHaveCount(0);

    const shPage = await browser.newPage();
    const shName = uniq('sh-story');
    await openAs(shPage, sh.api, backlogUrl(project));
    await shPage.getByTestId('kn-project-backlog-create-story-button').click();
    await shPage.getByTestId('kn-story-create-name-input').fill(shName);
    await shPage.getByTestId('kn-story-create-submit-button').click();
    await expect(
      shPage.getByTestId('kn-story-list-SANDBOX').getByTestId('kn-story-row-name'),
    ).toHaveText([tmName, shName]);
    await shPage.close();
  });

  test('a duplicate story name shows an error in the dialog', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, backlogUrl(project));
    await page.getByTestId('kn-project-backlog-create-story-button').click();
    await page.getByTestId('kn-story-create-name-input').fill(story.name);
    await page.getByTestId('kn-story-create-submit-button').click();
    await expect(page.getByTestId('kn-story-create-name-error')).toContainText(
      'A story with this name already exists.',
    );
  });

  test('accepting moves the story to the backlog and honors dependencies', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const base = await owner.api.createStory(project.id);
    const dependent = await owner.api.createStory(project.id, { dependsOnId: base.id });
    await openAs(page, owner.api, backlogUrl(project));

    await storyRow(page, dependent.uid).getByTestId(`kn-story-row-${dependent.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-accept-button').click();
    await expect(
      page.getByText(`It depends on "${base.name}", which must be accepted first.`).first(),
    ).toBeVisible();
    await expect(currentState(page)).toHaveText('Suggested');
    await detail(page).getByTestId('kn-story-detail-close-button').click();

    await storyRow(page, base.uid).getByTestId(`kn-story-row-${base.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-accept-button').click();
    await expect(currentState(page)).toHaveText('Accepted');
    await detail(page).getByTestId('kn-story-detail-close-button').click();
    await showView(page, 'backlog');
    await expect(storyRow(page, base.uid)).toBeVisible();

    await showView(page, 'sandbox');
    await storyRow(page, dependent.uid).getByTestId(`kn-story-row-${dependent.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-accept-button').click();
    await expect(currentState(page)).toHaveText('Accepted');
    await detail(page).getByTestId('kn-story-detail-close-button').click();

    await showView(page, 'backlog');
    await storyRow(page, base.uid).getByTestId(`kn-story-row-${base.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-return-button').click();
    await expect(
      page.getByText(`"${dependent.name}" depends on this story and is already accepted.`).first(),
    ).toBeVisible();
    await expect(currentState(page)).toHaveText('Accepted');
  });

  test('returning a story to the sandbox clears its estimate', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    await owner.api.estimateStory(project.id, story.id, 8);
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-effort-select')).toHaveValue('8');
    await detail(page).getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-return-button').click();
    await expect(currentState(page)).toHaveText('Suggested');
    await expect(detail(page).getByTestId('kn-story-detail-effort-select')).toHaveCount(0);
  });

  test('a story is estimated with Fibonacci values and the estimate can be cleared', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ poker: 'FIBONACCI' });
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-estimate-button')).toHaveCount(0);
    await pickOption(page, 'kn-story-detail-effort-select', /^13$/);
    await expect(notification(page, 'Story estimated at 13 points.')).toBeVisible();
    await expect(currentState(page)).toHaveText('Estimated');
    await expect(detail(page).getByTestId('kn-story-detail-effort-select')).toHaveValue('13');
    await expect(storyRow(page, story.uid).getByTestId('kn-story-row-effort')).toHaveText(
      'Effort 13',
    );

    await detail(page).getByTestId('kn-story-detail-clear-estimate-button').click();
    await expect(currentState(page)).toHaveText('Accepted');
    await expect(storyRow(page, story.uid).getByTestId('kn-story-row-effort')).toHaveText('-');
  });

  test('a picked effort is saved at once and the typed edits stay to save', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ poker: 'FIBONACCI' });
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');

    const renamed = uniq('renamed');
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-name-input').fill(renamed);
    await pickOption(page, 'kn-story-detail-effort-select', /^1$/);
    await expect(notification(page, 'Story estimated at 1 point.')).toBeVisible();
    await expect(currentState(page)).toHaveText('Estimated');
    await expect(storyRow(page, story.uid).getByTestId('kn-story-row-effort')).toHaveText(
      'Effort 1',
    );
    await expect(detail(page).getByTestId('kn-story-detail-name-input')).toHaveValue(renamed);
    await detail(page).getByTestId('kn-story-detail-save-button').click();
    await expect(notification(page, 'Story saved.')).toBeVisible();

    await page.reload();
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-name-input')).toHaveValue(renamed);
    await expect(detail(page).getByTestId('kn-story-detail-effort-select')).toHaveValue('1');
  });

  test('a typed effort is saved on Enter', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ poker: 'INTEGER' });
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    const input = detail(page).getByTestId('kn-story-detail-effort-input');
    await input.fill('4');
    await input.press('Enter');
    await expect(notification(page, 'Story estimated at 4 points.')).toBeVisible();
    await expect(currentState(page)).toHaveText('Estimated');
    await expect(notification(page, 'Story saved.')).toHaveCount(0);
  });

  test('at 375 px the effort field and the workflow steps keep their labels whole', async ({
    page,
    newUser,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const owner = await newUser();
    const project = await owner.api.createProject({ poker: 'FIBONACCI' });
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    await owner.api.estimateStory(project.id, story.id, 8);
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    const field = detail(page).getByTestId('kn-story-detail-estimate');
    const label = field.locator('label');
    await expect(label).toHaveText('Effort');
    expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const clear = (await detail(page)
      .getByTestId('kn-story-detail-clear-estimate-button')
      .boundingBox())!;
    const select = (await detail(page).getByTestId('kn-story-detail-effort-select').boundingBox())!;
    expect(select.x + select.width).toBeLessThanOrEqual(clear.x);

    const steps = detail(page).getByTestId('kn-workflow-bar').locator('li');
    await expect(steps).toHaveCount(6);
    expect(
      await steps.evaluateAll((items) => items.every((li) => li.scrollWidth <= li.clientWidth)),
    ).toBe(true);
  });

  test('backlog rank persists and a story cannot move before its dependency', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const first = await owner.api.createStory(project.id, { name: uniq('s1') });
    const second = await owner.api.createStory(project.id, {
      name: uniq('s2'),
      dependsOnId: first.id,
    });
    const third = await owner.api.createStory(project.id, { name: uniq('s3') });
    for (const story of [first, second, third]) {
      await owner.api.acceptStory(project.id, story.id);
    }
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');
    const list = page.getByTestId('kn-story-list-BACKLOG');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([
      first.name,
      second.name,
      third.name,
    ]);

    await page.getByTestId(`kn-story-row-${third.uid}-up`).click();
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([
      first.name,
      third.name,
      second.name,
    ]);
    await page.reload();
    await showView(page, 'backlog');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([
      first.name,
      third.name,
      second.name,
    ]);
    expect(await storyNames(owner.api, project, 'BACKLOG')).toEqual([
      first.name,
      third.name,
      second.name,
    ]);

    await page.getByTestId(`kn-story-row-${first.uid}-down`).click();
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([
      third.name,
      first.name,
      second.name,
    ]);
    await page.getByTestId(`kn-story-row-${second.uid}-up`).click();
    await expect(
      page
        .getByText(
          `This order would put the story on the wrong side of "${first.name}": a story stays after the story it depends on.`,
        )
        .first(),
    ).toBeVisible();
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([
      third.name,
      first.name,
      second.name,
    ]);
  });

  test('stories are reordered by mouse drag in the sandbox', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const a = await owner.api.createStory(project.id, { name: uniq('da') });
    const b = await owner.api.createStory(project.id, { name: uniq('db') });
    const c = await owner.api.createStory(project.id, { name: uniq('dc') });
    await openAs(page, owner.api, backlogUrl(project));
    const list = page.getByTestId('kn-story-list-SANDBOX');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([a.name, b.name, c.name]);

    const ranked = page.waitForResponse((r) => r.url().endsWith(`/stories/${c.id}/rank`));
    await dragBy(
      page,
      page.getByTestId(`kn-story-row-${c.uid}-handle`),
      storyRow(page, a.uid),
      'before',
    );
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([c.name, a.name, b.name]);
    await ranked;
    await page.reload();
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([c.name, a.name, b.name]);
  });

  test('story detail rules differ between the creator and the Product Owner', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const other = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    await owner.api.setRoles(project.id, other.user.id, ['TEAM_MEMBER']);
    const story = await tm.api.createStory(project.id);

    await openAs(page, tm.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-name-input')).toBeEnabled();
    await expect(detail(page).getByTestId('kn-story-detail-accept-button')).toHaveCount(0);
    await detail(page).getByTestId('kn-story-detail-actions-menu').click();
    await expect(page.getByTestId('kn-story-detail-delete-button')).toBeVisible();
    await page.keyboard.press('Escape');
    const renamed = uniq('renamed');
    await detail(page).getByTestId('kn-story-detail-name-input').fill(renamed);
    await detail(page).getByTestId('kn-story-detail-save-button').click();
    await expect(storyRow(page, story.uid).getByTestId('kn-story-row-name')).toHaveText(renamed);

    const otherPage = await browser.newPage();
    await openAs(otherPage, other.api, backlogUrl(project));
    await storyRow(otherPage, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(otherPage).getByTestId('kn-story-detail-readonly')).toBeVisible();
    await expect(detail(otherPage).getByTestId('kn-story-detail-name-input')).toHaveAttribute(
      'readonly',
      '',
    );
    await expect(detail(otherPage).getByTestId('kn-story-detail-save-button')).toHaveCount(0);
    await otherPage.close();

    await owner.api.acceptStory(project.id, story.id);
    await page.reload();
    await showView(page, 'backlog');
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-readonly')).toBeVisible();
    await expect(detail(page).getByTestId('kn-story-detail-name-input')).toHaveAttribute(
      'readonly',
      '',
    );
    await expect(detail(page).getByTestId('kn-story-detail-estimate')).toBeVisible();

    const ownerPage = await browser.newPage();
    await openAs(ownerPage, owner.api, backlogUrl(project));
    await showView(ownerPage, 'backlog');
    await storyRow(ownerPage, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(ownerPage).getByTestId('kn-story-detail-name-input')).toBeEnabled();
    await expect(
      detail(ownerPage).getByTestId('kn-story-detail-estimate-action-button'),
    ).toBeVisible();
    await ownerPage.close();
  });

  test('a story with its own colour is filled with it like a feature note, the feature keeps its chip', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const feature = await api.createFeature(project.id, 'Checkout');
    const story = await api.createStory(project.id, { featureId: feature.id });
    await openAs(page, api, backlogUrl(project));
    const note = storyRow(page, story.uid).locator('kn-story-note');
    await expect(note).not.toHaveClass(/kn-card-owned/);

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-color-swatch-none')).toBeChecked();
    await detail(page)
      .getByTestId('kn-story-detail-color-swatch-green')
      .locator('xpath=..')
      .click();
    await detail(page).getByTestId('kn-story-detail-save-button').click();
    await expect(note).toHaveClass(/kn-card-owned/);
    await expect(note).toHaveCSS('background-image', /linear-gradient.*34, 197, 94/);
    await expect(note).toHaveCSS('color', 'rgb(0, 0, 0)');
    await expect(note).toHaveCSS('border-left-color', 'rgba(0, 0, 0, 0)');
    await expect(note.getByTestId('kn-story-row-feature')).toHaveText('Checkout');

    // A list row is filled too.
    await page.getByTestId('kn-project-backlog-mode-list').click();
    await expect(note).toHaveCSS('background-image', /linear-gradient.*34, 197, 94/);
    await page.getByTestId('kn-project-backlog-mode-small').click();

    await detail(page).getByTestId('kn-story-detail-color-swatch-none').locator('xpath=..').click();
    await detail(page).getByTestId('kn-story-detail-save-button').click();
    await expect(note).not.toHaveClass(/kn-card-owned/);
    await expect(note).toHaveCSS('background-image', 'none');
    await expect(note).toHaveCSS('border-left-color', 'rgb(59, 130, 246)');
  });

  test('tags have their own row under a long feature on every note size, "+n" lists the rest on hover and keyboard focus', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const feature = await api.createFeature(project.id, 'Payment by card and wallet on mobile');
    const tags = ['frontend', 'payments-provider', 'observability', 'security'];
    await api.createTags(project.id, tags);
    const story = await api.createStory(project.id, {
      name: `${'A rather long story name '.repeat(3)}`.trim(),
      featureId: feature.id,
      tags,
    });
    await openAs(page, api, backlogUrl(project));
    const note = storyRow(page, story.uid).locator('kn-story-note');
    const more = note.getByTestId('kn-note-tags-more');

    for (const mode of ['small', 'grid', 'list'] as const) {
      await page.getByTestId(`kn-project-backlog-mode-${mode}`).click();
      const visible = await shownTags(note);
      expect(visible.length, mode).toBeGreaterThan(0);
      for (const tag of visible) {
        expectReadableTag(tag, mode);
      }
      if (visible.length < tags.length) {
        // "+n" follows the last tag shown, not the end of the row.
        const count = (await more.boundingBox())!;
        expect(count.x - visible[visible.length - 1].right, mode).toBeLessThanOrEqual(8);
      }
      await expect(more).toHaveText(`+${tags.length - visible.length}`);
      const chip = (await note.getByTestId('kn-story-row-feature').boundingBox())!;
      const row = (await note.locator('kn-note-tags').boundingBox())!;
      const card = (await note.boundingBox())!;
      if (mode !== 'list') {
        expect(row.y, mode).toBeGreaterThanOrEqual(chip.y + chip.height);
      }
      // Nothing cut at the bottom of the note.
      const state = (await note.getByTestId('kn-story-row-state').boundingBox())!;
      expect(state.y + state.height, mode).toBeLessThanOrEqual(card.y + card.height);
    }

    await page.getByTestId('kn-project-backlog-mode-small').click();
    const tooltip = page.getByRole('tooltip');
    const names = async () => (await tooltip.textContent())!.split(', ').sort();
    let hidden: string[] = [];
    // The row fits its tags again once the note has its new size: read them until the hint agrees.
    await expect(async () => {
      const shownNames = (await shownTags(note)).map((tag) => tag.name);
      hidden = tags.filter((name) => !shownNames.includes(name)).sort();
      await more.hover();
      await expect(tooltip).toBeVisible({ timeout: 1000 });
      expect(await names()).toEqual(hidden);
    }).toPass();
    expect(hidden.length).toBeGreaterThan(0);
    const hint = tooltip.filter({ hasText: hidden[0] });
    await page.mouse.move(0, 0);
    await expect(hint).toHaveCount(0);
    // The note is inside its open button: focusing that button by keyboard shows the same hint.
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(hint).toBeVisible();
    expect(await names()).toEqual(hidden);
  });

  test('a creator deletes their own suggested story after confirming', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-delete-button').click();
    await expect(dialog(page)).toContainText(`${project.pkey}-${story.uid}`);
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('kn-story-list-SANDBOX-empty')).toBeVisible();
    await expect(detail(page)).toHaveCount(0);
  });
});

test.describe('story templates', () => {
  test('generating tasks from a template skips the tasks the story already has', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.readyStory(project.id);
    const names = [uniq('task-a'), uniq('task-b'), uniq('task-c')];
    await owner.api.createStoryTask(project.id, story.id, { name: names[0] });
    const template = await owner.api.createStoryTemplate(project.id, names);
    await openAs(page, owner.api, `${backlogUrl(project)}?story=${story.id}&tab=tasks`);

    await pickOption(page, 'kn-story-tasks-generate-select', new RegExp(template.name));
    await page.getByTestId('kn-story-tasks-generate-button').click();
    await expect(notification(page, '2 tasks created, 1 skipped.')).toBeVisible();
    await expect(
      page
        .getByTestId('kn-story-tasks-list')
        .locator('[data-testid^="kn-story-task-"][data-testid$="-open"]'),
    ).toHaveText(names);
  });
});

test.describe('acceptance tests', () => {
  test('are created, edited, reordered and deleted from the story detail', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await page.getByTestId('kn-story-detail-tab-tests').click();

    await expect(page.getByTestId('kn-acceptance-tests-empty')).toBeVisible();
    const first = uniq('check-a');
    const second = uniq('check-b');
    for (const name of [first, second]) {
      await page.getByTestId('kn-acceptance-tests-add-button').click();
      await page.getByTestId('kn-acceptance-tests-name-input').fill(name);
      await page.getByTestId('kn-acceptance-tests-save-button').click();
      await expect(page.getByTestId('kn-acceptance-tests-form')).toHaveCount(0);
    }
    const list = page.getByTestId('kn-acceptance-tests-list');
    await expect(list.getByTestId('kn-acceptance-test-name')).toHaveText([first, second]);
    await expect(storyRow(page, story.uid).getByTestId('kn-story-row-test')).toHaveAttribute(
      'data-state',
      'TO_CHECK',
    );

    await page.getByTestId('kn-acceptance-test-down-1').click();
    await expect(list.getByTestId('kn-acceptance-test-name')).toHaveText([second, first]);

    await page.getByTestId('kn-acceptance-test-edit-1').click();
    const edited = uniq('check-edited');
    await page.getByTestId('kn-acceptance-tests-name-input').fill(edited);
    await page.getByTestId('kn-acceptance-tests-save-button').click();
    await expect(list.getByTestId('kn-acceptance-test-name')).toHaveText([second, edited]);

    await page.getByTestId('kn-acceptance-tests-add-button').click();
    await page.getByTestId('kn-acceptance-tests-save-button').click();
    await expect(page.getByTestId('kn-acceptance-tests-name-error')).toBeVisible();
    await page.getByTestId('kn-acceptance-tests-cancel-button').click();

    await page.getByTestId('kn-acceptance-test-state-1').locator('xpath=..').click();
    await expect(page.getByRole('option', { name: 'To check' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Success' })).toHaveCount(0);
    await expect(page.getByRole('option', { name: 'Failed' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByTestId('kn-acceptance-test-delete-1').click();
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(list.getByTestId('kn-acceptance-test-name')).toHaveText([second]);
  });
});

test.describe('story drawer', () => {
  test('fits a 768px wide viewport', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page)).toBeVisible();

    await expect
      .poll(async () => {
        const box = (await detail(page).boundingBox())!;
        return box.x >= 0 && box.x + box.width <= 768;
      })
      .toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('Escape closes an open dropdown but keeps the drawer open', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();

    await detail(page).getByTestId('kn-story-detail-type-select').locator('xpath=..').click();
    await expect(page.getByRole('option', { name: 'Defect' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('option', { name: 'Defect' })).toHaveCount(0);
    await expect(detail(page)).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(detail(page)).toHaveCount(0);
  });

  test('asks before discarding unsaved edits', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, backlogUrl(project));
    const open = storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`);

    await open.click();
    await expect
      .poll(() =>
        page.evaluate(() => !!document.activeElement?.closest('[data-testid=kn-story-detail]')),
      )
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(detail(page)).toHaveCount(0);

    await open.click();
    const name = detail(page).getByTestId('kn-story-detail-name-input');
    await name.fill('Unsaved name');
    await name.press('Escape');
    await expect(dialog(page)).toContainText('Discard changes?');
    await dialog(page).getByRole('button', { name: 'Keep editing' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(name).toHaveValue('Unsaved name');

    await name.press('Escape');
    await dialog(page).getByRole('button', { name: 'Discard' }).press('Enter');
    await expect(detail(page)).toHaveCount(0);
    await expect(storyRow(page, story.uid).getByTestId('kn-story-row-name')).toHaveText(story.name);
    // The confirm dialog holds the focus until it leaves; then the row gets it back.
    await expect(open).toBeFocused();
    await page.waitForTimeout(500);
    await expect(open).toBeFocused();

    await open.click();
    await detail(page).getByTestId('kn-story-detail-name-input').fill('Unsaved name');
    await detail(page).getByTestId('kn-story-detail-close-button').click();
    await dialog(page).getByRole('button', { name: 'Discard' }).click();
    await expect(detail(page)).toHaveCount(0);
  });
});

test.describe('archived project', () => {
  test('the backlog is read only', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);
    const story = await owner.api.createStory(project.id);
    await owner.api.post(`/api/v1/projects/${project.id}/archive`);
    await openAs(page, owner.api, backlogUrl(project));

    await expect(page.getByTestId('kn-project-backlog-archived-notice')).toBeVisible();
    await expect(page.getByTestId('kn-project-backlog-create-story-button')).toHaveCount(0);
    await expect(page.getByTestId(`kn-story-row-${story.uid}-handle`)).toHaveCount(0);

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-readonly')).toBeVisible();
    await expect(detail(page).getByTestId('kn-story-detail-accept-button')).toHaveCount(0);
    await expect(detail(page).getByTestId('kn-acceptance-tests-add-button')).toHaveCount(0);
    await detail(page).getByTestId('kn-story-detail-close-button').click();

    await page.goto(app(`/projects/${project.id}/features`));
    await page.getByTestId(`kn-feature-row-${feature.uid}-open`).click();
    await expect(page.getByTestId('kn-feature-detail-readonly')).toBeVisible();
    await expect(page.getByTestId('kn-project-features-create-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-feature-detail-save-button')).toHaveCount(0);
  });

  test('stays writable for an admin, with an admin notice', async ({ page, newUser, adminApi }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);
    const story = await owner.api.createStory(project.id);
    await owner.api.post(`/api/v1/projects/${project.id}/archive`);
    await openAs(page, adminApi, backlogUrl(project));

    await expect(page.getByTestId('kn-project-backlog-archived-notice')).toContainText(
      'As an administrator you can still change it.',
    );
    await expect(storyRow(page, story.uid)).toBeVisible();

    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await expect(detail(page).getByTestId('kn-story-detail-save-button')).toBeVisible();
    await expect(detail(page).getByTestId('kn-story-detail-name-input')).toBeEnabled();
    await detail(page).getByTestId('kn-story-detail-close-button').click();

    await page.goto(app(`/projects/${project.id}/features`));
    await expect(page.getByTestId('kn-project-features-create-button')).toBeVisible();
    await page.getByTestId(`kn-feature-row-${feature.uid}-open`).click();
    await expect(page.getByTestId('kn-feature-detail-save-button')).toBeVisible();
  });
});

test.describe('story conversions', () => {
  const menuAction = async (page: Page, testId: string) => {
    await detail(page).getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId(testId).click();
    // The closed menu stays in the DOM during its leave animation; reopening it meanwhile shows two.
    await expect(page.getByTestId(testId)).toHaveCount(0);
  };

  test('the Product Owner copies and splits a story', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id, { name: uniq('split') });
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();

    await menuAction(page, 'kn-story-detail-copy-button');
    await expect(page.getByText(`Story copied as ${story.name}_1.`).first()).toBeVisible();
    await expect(page.getByTestId('kn-story-list-SANDBOX').getByRole('listitem')).toHaveCount(2);

    await menuAction(page, 'kn-story-detail-split-button');
    await page.getByTestId('kn-story-split-name-0').fill(`${story.name} A`);
    await page.getByTestId('kn-story-split-name-1').fill(`${story.name} B`);
    await page.getByTestId('kn-story-split-submit-button').click();
    await expect(page.getByText('Story split into 2 stories.').first()).toBeVisible();
    await expect(detail(page).getByTestId('kn-story-detail-name')).toHaveText(`${story.name} A`);
    await expect(page.getByTestId('kn-story-list-SANDBOX').getByRole('listitem')).toHaveCount(3);
  });

  test('the Product Owner turns a sandbox story into a feature', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id, { name: uniq('to-feature') });
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();

    await menuAction(page, 'kn-story-detail-turn-feature-button');
    await dialog(page).getByRole('button', { name: 'Turn into feature' }).click();
    await expect(detail(page)).toHaveCount(0);
    await expect(page.getByTestId('kn-story-list-SANDBOX-empty')).toBeVisible();
    await page.getByTestId('kn-project-features-tab').click();
    await expect(page.getByTestId('kn-feature-row-name')).toHaveText(story.name);
  });
});

test.describe('bulk edit', () => {
  test('Ctrl click selects stories, then they are tagged and accepted together', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const a = await owner.api.createStory(project.id, { name: uniq('bulk-a') });
    const b = await owner.api.createStory(project.id, { name: uniq('bulk-b') });
    const c = await owner.api.createStory(project.id, { name: uniq('bulk-c') });
    await owner.api.createTags(project.id, ['Urgent']);
    await openAs(page, owner.api, backlogUrl(project));

    await page.getByTestId(`kn-story-row-${a.uid}-open`).click({ modifiers: ['ControlOrMeta'] });
    await page.getByTestId(`kn-story-row-${c.uid}-open`).click({ modifiers: ['Shift'] });
    const bulk = page.getByTestId('kn-story-bulk');
    await expect(bulk.getByTestId('kn-story-bulk-title')).toHaveText('3 stories selected');

    await page.getByTestId(`kn-story-row-${b.uid}-open`).click({ modifiers: ['ControlOrMeta'] });
    await expect(bulk.getByTestId('kn-story-bulk-title')).toHaveText('2 stories selected');

    await pickOption(page, 'kn-story-bulk-tag-select', 'Urgent');
    await bulk.getByTestId('kn-story-bulk-tag-button').click();
    await expect(page.getByText('2 stories updated.').first()).toBeVisible();
    await expect(storyRow(page, a.uid).getByTestId('kn-note-tag')).toHaveText('Urgent');

    await bulk.getByTestId('kn-story-bulk-accept-button').click();
    await expect(page.getByText('2 stories accepted.').first()).toBeVisible();
    await expect(bulk).toHaveCount(0);
    await expect(page.getByTestId('kn-project-backlog-view-backlog')).toContainText('(2)');
    await expect(storyRow(page, b.uid)).toBeVisible();
  });
});

test.describe('backlog toolbar and keyboard', () => {
  test('the Done and All windows list finished and every story, without reordering', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const open = await owner.api.createStory(project.id, { name: uniq('open') });
    await openAs(page, owner.api, backlogUrl(project));
    await expect(page.getByTestId('kn-project-backlog-view-done')).toContainText('(0)');
    await expect(page.getByTestId('kn-project-backlog-view-all')).toContainText('(1)');
    await showView(page, 'all');
    await expect(storyRow(page, open.uid)).toBeVisible();
    await expect(page.getByTestId(`kn-story-row-${open.uid}-up`)).toHaveCount(0);
    await showView(page, 'done');
    await expect(page.getByTestId('kn-story-list-DONE-empty')).toBeVisible();

    await page.getByTestId('kn-project-backlog-mode-list').click();
    await showView(page, 'all');
    await expect(page.getByTestId('kn-story-list-ALL')).toHaveClass(/kn-note-grid-list/);
    await page.reload();
    await showView(page, 'all');
    await expect(page.getByTestId('kn-story-list-ALL')).toHaveClass(/kn-note-grid-list/);
  });

  test('a list-mode row keeps its name and state readable on a phone and a desktop', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id, {
      name: `${uniq('list')} pay an order by card with three-step authentication on every bank`,
    });
    await openAs(page, owner.api, backlogUrl(project));
    await page.getByTestId('kn-project-backlog-mode-list').click();
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expectReadableListRow(storyRow(page, story.uid), 'kn-story-row');
    }
  });

  test('the open story and its details tab are kept in the URL', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openAs(page, owner.api, backlogUrl(project));
    await storyRow(page, story.uid).getByTestId(`kn-story-row-${story.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-tab-comments').click();
    await expect(page).toHaveURL(new RegExp(`story=${story.id}&tab=comments`));
    await page.reload();
    await expect(detail(page).getByTestId('kn-story-detail-tab-panel-comments')).toBeVisible();
    await detail(page).getByTestId('kn-story-detail-close-button').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
  });

  test('a keyboard move keeps the focus on the moved row', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const a = await owner.api.createStory(project.id, { name: uniq('ka') });
    const b = await owner.api.createStory(project.id, { name: uniq('kb') });
    const c = await owner.api.createStory(project.id, { name: uniq('kc') });
    await openAs(page, owner.api, backlogUrl(project));
    const list = page.getByTestId('kn-story-list-SANDBOX');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([a.name, b.name, c.name]);

    const up = page.getByTestId(`kn-story-row-${c.uid}-up`);
    await up.focus();
    await page.keyboard.press('Enter');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([a.name, c.name, b.name]);
    await expect(up).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([c.name, a.name, b.name]);
    await expect(page.getByTestId(`kn-story-row-${c.uid}-down`)).toBeFocused();
    await expect
      .poll(() => storyNames(owner.api, project, 'SANDBOX'))
      .toEqual([c.name, a.name, b.name]);
  });

  test('search and filters narrow the list, show the total and pause reordering', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id, uniq('feat'));
    const login = await owner.api.createStory(project.id, {
      name: uniq('login'),
      featureId: feature.id,
    });
    const crash = await owner.api.createStory(project.id, { name: uniq('crash'), type: 'DEFECT' });
    for (const story of [login, crash]) {
      await owner.api.acceptStory(project.id, story.id);
    }
    await owner.api.estimateStory(project.id, login.id, 3);
    await owner.api.estimateStory(project.id, crash.id, 5);
    await openAs(page, owner.api, backlogUrl(project));
    await showView(page, 'backlog');
    const list = page.getByTestId('kn-story-list-BACKLOG');
    const total = page.getByTestId('kn-project-backlog-total');
    await expect(total).toHaveText('Stories: 2 · Points: 8');
    await expect(page.getByTestId(`kn-story-row-${login.uid}-up`)).toBeVisible();

    await page.getByTestId('kn-project-backlog-search-input').fill(crash.name);
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([crash.name]);
    await expect(total).toHaveText('Stories: 1 · Points: 5');
    await expect(page.getByTestId('kn-project-backlog-reorder-hint')).toBeVisible();
    await expect(page.getByTestId(`kn-story-row-${crash.uid}-up`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-story-row-${crash.uid}-handle`)).toHaveCount(0);

    await page.getByTestId('kn-project-backlog-clear-filters-button').click();
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([login.name, crash.name]);

    await pickOption(page, 'kn-project-backlog-feature-filter', feature.name);
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([login.name]);
    await page.getByTestId('kn-project-backlog-clear-filters-button').click();

    await pickOption(page, 'kn-project-backlog-type-filter', 'Defect');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([crash.name]);

    await page.getByTestId('kn-project-backlog-search-input').fill('no such story');
    await expect(page.getByTestId('kn-project-backlog-no-match')).toBeVisible();
    await page.getByTestId('kn-project-backlog-no-match-clear-button').click();
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([login.name, crash.name]);
    await expect(page.getByTestId('kn-project-backlog-reorder-hint')).toHaveCount(0);
  });
});

test.describe('backlog filters', () => {
  test('the view and the filters are in the URL: a copied link shows them, Back past a story keeps them', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const defect = await owner.api.createStory(project.id, { name: uniq('Crash'), type: 'DEFECT' });
    const story = await owner.api.createStory(project.id, { name: uniq('Upload') });
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await expect(page.getByTestId(`kn-story-row-${story.uid}`)).toBeVisible();

    await page.getByTestId('kn-project-backlog-view-all').click();
    await pickOption(page, 'kn-project-backlog-type-filter', 'Defect');
    await expect(page.getByTestId(`kn-story-row-${story.uid}`)).toHaveCount(0);
    await expect(page).toHaveURL(/view=all&type=DEFECT/);

    const link = page.url();
    const other = await page.context().newPage();
    await other.goto(link);
    await expect(other.getByTestId(`kn-story-row-${defect.uid}`)).toBeVisible();
    await expect(other.getByTestId(`kn-story-row-${story.uid}`)).toHaveCount(0);
    await expect(other.getByTestId('kn-project-backlog-view-all')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await other.close();

    await page.getByTestId(`kn-story-row-${defect.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('kn-story-detail')).toHaveCount(0);
    await expect(page.getByTestId(`kn-story-row-${story.uid}`)).toHaveCount(0);
  });

  test('a long feature, tag or actor name stays readable at 1280 px and does not move the bar', async ({
    page,
    newUser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(
      project.id,
      uniq('Customer self-service payments and invoicing portal'),
    );
    const actor = await owner.api.post<{ id: number; name: string }>(
      `/api/v1/projects/${project.id}/actors`,
      { name: uniq('Accounts payable administrator of a partner') },
    );
    const tag = 'compliance-and-regulatory-reporting';
    await owner.api.createTags(project.id, [tag]);
    await owner.api.createStory(project.id, { featureId: feature.id, tags: [tag] });
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);

    for (const [id, name] of [
      ['feature', feature.name],
      ['tag', tag],
      ['actor', actor.name],
    ]) {
      const input = page.getByTestId(`kn-project-backlog-${id}-filter`);
      const field = input.locator('xpath=ancestor::tui-textfield');
      const before = await field.boundingBox();
      expect(before!.width).toBeGreaterThanOrEqual(190);
      await pickOption(page, `kn-project-backlog-${id}-filter`, name);
      await expect(input).toHaveValue(name);
      expect(await field.boundingBox()).toEqual(before);
      expect(await input.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
      await field.hover();
      await expect(page.locator('tui-hint')).toContainText(name);
      await page.mouse.move(0, 0);
      await expect(page.locator('tui-hint')).toHaveCount(0);
      // The hint follows a focus reached with the keyboard: Tab into the field.
      await input.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(input).toBeFocused();
      await expect(page.locator('tui-hint')).toContainText(name);
      await page.keyboard.press('Escape');
      await input.blur();
    }
  });
});
