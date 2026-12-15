// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator, Page } from '@playwright/test';
import {
  Api,
  TestProject,
  addDays,
  dialog,
  expect,
  notification,
  openAs,
  test,
  today,
  uniq,
} from './fixtures';

interface TestComment {
  id: number;
  body: string;
}

const thread = (scope: Page | Locator) => scope.getByTestId('kn-comment-thread');
const commentRow = (scope: Page | Locator, body: string) =>
  thread(scope).locator('li[data-testid^="kn-comment-"]').filter({ hasText: body });

async function commentId(row: Locator): Promise<number> {
  const testId = (await row.getAttribute('data-testid')) ?? '';
  return Number(testId.replace('kn-comment-', ''));
}

function postComment(api: Api, project: TestProject, path: string, body: string) {
  return api.post<TestComment>(`/api/v1/projects/${project.id}/${path}/comments`, { body });
}

async function openStory(page: Page, api: Api, project: TestProject, uid: number) {
  await openAs(page, api, `/projects/${project.id}/backlog`);
  await page.getByTestId('kn-project-backlog-view-sandbox').click();
  await page.getByTestId(`kn-story-row-${uid}-open`).click();
  await expect(page.getByTestId('kn-story-detail')).toBeVisible();
  await page.getByTestId('kn-story-detail-tab-comments').click();
  await expect(page.getByTestId('kn-comment-thread-loading')).toHaveCount(0);
  await expect(page.getByTestId('kn-comment-thread-title')).toBeVisible();
}

async function addComment(page: Page, scope: Page | Locator, body: string): Promise<Locator> {
  await thread(scope).getByTestId('kn-comment-thread-input').fill(body);
  await thread(scope).getByTestId('kn-comment-thread-submit-button').click();
  await expect(notification(page, 'Comment added')).toBeVisible();
  const row = commentRow(scope, body);
  await expect(row).toBeVisible();
  return row;
}

async function openMenuItem(page: Page, id: number, item: 'edit' | 'delete') {
  await page.getByTestId(`kn-comment-${id}-menu`).click();
  const option = page.getByTestId(`kn-comment-${id}-${item}`);
  await option.click();
  // The menu leaves with an animation; a menu reopened meanwhile would duplicate the option.
  await expect(option).toHaveCount(0);
}

async function editComment(page: Page, scope: Page | Locator, id: number, body: string) {
  await openMenuItem(page, id, 'edit');
  const input = thread(scope).getByTestId(`kn-comment-${id}-edit-input`);
  await expect(input).toBeFocused();
  await input.fill(body);
  await thread(scope).getByTestId(`kn-comment-${id}-save-button`).click();
  await expect(notification(page, 'Comment updated')).toBeVisible();
  await expect(thread(scope).getByTestId(`kn-comment-${id}-body`)).toHaveText(body);
  await expect(thread(scope).getByTestId(`kn-comment-${id}-edited`)).toBeVisible();
}

async function deleteComment(page: Page, scope: Page | Locator, id: number) {
  await openMenuItem(page, id, 'delete');
  const confirm = page.getByRole('dialog').filter({ hasText: 'Delete your comment?' });
  await confirm.getByRole('button', { name: 'Delete comment' }).click();
  await expect(notification(page, 'Comment deleted')).toBeVisible();
  await expect(thread(scope).getByTestId(`kn-comment-${id}`)).toHaveCount(0);
  await expect(thread(scope).getByTestId('kn-comment-thread-input')).toBeFocused();
}

async function lifecycle(page: Page, scope: Page | Locator) {
  await expect(thread(scope).getByTestId('kn-comment-thread-empty')).toBeVisible();
  const body = uniq('note');
  const row = await addComment(page, scope, body);
  const id = await commentId(row);
  await expect(thread(scope).getByTestId('kn-comment-thread-title')).toHaveText('Comments (1)');
  await expect(row.getByTestId(`kn-comment-${id}-author`)).toHaveText(/Quinn/);

  await editComment(page, scope, id, `${body} edited`);
  await deleteComment(page, scope, id);
  await expect(thread(scope).getByTestId('kn-comment-thread-title')).toHaveText('Comments');
  await expect(thread(scope).getByTestId('kn-comment-thread-empty')).toBeVisible();
}

test.describe('comments', () => {
  test('a member adds, edits and deletes their own comment on a story', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openStory(page, owner.api, project, story.uid);
    await lifecycle(page, page.getByTestId('kn-story-detail'));
  });

  test('keeps line breaks and submits with Ctrl+Enter', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openStory(page, owner.api, project, story.uid);

    const input = page.getByTestId('kn-comment-thread-input');
    await expect(page.getByTestId('kn-comment-thread-submit-button')).toBeDisabled();
    await input.fill('First line\nSecond line');
    await input.press('Control+Enter');
    await expect(notification(page, 'Comment added')).toBeVisible();
    await expect(thread(page).locator('[data-testid$="-body"]').last()).toHaveText(
      'First line\nSecond line',
    );
    await expect(input).toHaveValue('');
  });

  test('a member adds, edits and deletes their own comment on a task', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { api } = owner;
    const project = await api.createProject();
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await api.readyStory(project.id);
    await api.planStory(project.id, story.id, sprint.id);
    const task = await api.createStoryTask(project.id, story.id);

    await openAs(page, api, `/projects/${project.id}/board`);
    await page.getByTestId(`kn-task-card-${task.uid}-open`).click();
    const drawer = page.getByTestId('kn-task-detail');
    await expect(drawer).toBeVisible();
    await drawer.getByTestId('kn-task-detail-tab-comments').click();
    await lifecycle(page, drawer);
  });

  test('the product owner adds, edits and deletes their own comment on a feature', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id);

    await openAs(page, owner.api, `/projects/${project.id}/features`);
    await page.getByTestId(`kn-feature-row-${feature.uid}-open`).click();
    const panel = page.getByTestId('kn-feature-detail');
    await panel.getByTestId('kn-feature-detail-tab-comments').click();
    await lifecycle(page, panel);
  });

  test('a team member opens a feature read only and comments on it', async ({ page, newUser }) => {
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const feature = await owner.api.createFeature(project.id);

    await openAs(page, tm.api, `/projects/${project.id}/features`);
    await page.getByTestId(`kn-feature-row-${feature.uid}-open`).click();
    const panel = page.getByTestId('kn-feature-detail');
    await expect(panel.getByTestId('kn-feature-detail-readonly')).toBeVisible();
    await expect(panel.getByTestId('kn-feature-detail-name-input')).toHaveAttribute('readonly', '');
    await expect(panel.getByTestId('kn-feature-detail-save-button')).toHaveCount(0);

    await panel.getByTestId('kn-feature-detail-tab-comments').click();
    const row = await addComment(page, panel, uniq('tm-feature-note'));
    const id = await commentId(row);
    await editComment(page, panel, id, uniq('tm-feature-edited'));
    await panel.getByTestId('kn-feature-detail-close-button').click();
    await expect(panel).toHaveCount(0);
  });

  test('the feature creation dialog has no comments', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, `/projects/${project.id}/features`);
    await page.getByTestId('kn-feature-list-empty-create-button').click();
    await expect(dialog(page).getByTestId('kn-feature-dialog-form')).toBeVisible();
    await expect(dialog(page).getByTestId('kn-comment-thread')).toHaveCount(0);
  });

  test('a product owner deletes a team member comment but cannot edit it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const po = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, po.user.id, ['PRODUCT_OWNER']);
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const story = await owner.api.createStory(project.id);
    const comment = await postComment(tm.api, project, `stories/${story.id}`, uniq('tm-note'));

    await openStory(page, po.api, project, story.uid);
    const drawer = page.getByTestId('kn-story-detail');
    await expect(drawer.getByTestId(`kn-comment-${comment.id}-author`)).toHaveText(
      `${tm.user.firstName} ${tm.user.lastName}`,
    );
    await page.getByTestId(`kn-comment-${comment.id}-menu`).click();
    await expect(page.getByTestId(`kn-comment-${comment.id}-delete`)).toBeVisible();
    await expect(page.getByTestId(`kn-comment-${comment.id}-edit`)).toHaveCount(0);
    await page.getByTestId(`kn-comment-${comment.id}-delete`).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Delete the comment by' });
    await expect(confirm).toContainText(`${tm.user.firstName} ${tm.user.lastName}`);
    await confirm.getByRole('button', { name: 'Delete comment' }).click();
    await expect(notification(page, 'Comment deleted')).toBeVisible();
    await expect(drawer.getByTestId(`kn-comment-${comment.id}`)).toHaveCount(0);
  });

  test('a stakeholder can comment on a story', async ({ page, newUser }) => {
    const owner = await newUser();
    const sh = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, sh.user.id, ['STAKEHOLDER']);
    const story = await owner.api.createStory(project.id);

    await openStory(page, sh.api, project, story.uid);
    const drawer = page.getByTestId('kn-story-detail');
    const row = await addComment(page, drawer, uniq('sh-note'));
    const id = await commentId(row);
    await expect(page.getByTestId(`kn-comment-${id}-menu`)).toBeVisible();
  });

  test('a team member sees no actions on the comment of another member', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const author = await newUser();
    const reader = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, author.user.id, ['TEAM_MEMBER']);
    await owner.api.setRoles(project.id, reader.user.id, ['TEAM_MEMBER']);
    const story = await owner.api.createStory(project.id);
    const comment = await postComment(author.api, project, `stories/${story.id}`, uniq('note'));

    await openStory(page, reader.api, project, story.uid);
    const drawer = page.getByTestId('kn-story-detail');
    await expect(drawer.getByTestId(`kn-comment-${comment.id}-body`)).toHaveText(comment.body);
    await expect(drawer.getByTestId(`kn-comment-${comment.id}-menu`)).toHaveCount(0);
    await expect(drawer.getByTestId('kn-comment-thread-input')).toBeVisible();
  });

  test('shows links, a named actions menu and the overflow of a long comment', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const posted = await postComment(
      owner.api,
      project,
      `stories/${story.id}`,
      'Spec at https://example.com/spec.',
    );
    await owner.api.put('/api/v1/me', {
      email: owner.user.email,
      firstName: 'Bartholomew-Maximilian Alexandre-Christophe',
      lastName: 'Vandenberghe-Montgomery de la Rochefoucauld Dupont',
    });
    await page.setViewportSize({ width: 768, height: 900 });
    await openStory(page, owner.api, project, story.uid);

    const link = page.getByTestId(`kn-comment-${posted.id}-body`).getByRole('link');
    await expect(link).toHaveText('https://example.com/spec');
    await expect(link).toHaveAttribute('href', 'https://example.com/spec');
    await expect(link).toHaveAttribute('target', '_blank');
    const threadBox = await page.getByTestId('kn-comment-thread').boundingBox();
    const menu = await page.getByTestId(`kn-comment-${posted.id}-menu`).boundingBox();
    expect(menu!.x + menu!.width).toBeLessThanOrEqual(threadBox!.x + threadBox!.width + 1);
    const author = page.getByTestId(`kn-comment-${posted.id}-author`);
    expect(await author.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(page.getByTestId(`kn-comment-${posted.id}-menu`)).toHaveAccessibleName(
      /^Actions for the comment by Bartholomew-Maximilian .+, /,
    );

    const input = page.getByTestId('kn-comment-thread-input');
    await input.fill('x'.repeat(5002));
    await expect(page.getByTestId('kn-comment-thread-input-error')).toHaveText(
      '2 characters over the 5000 character limit',
    );
    await expect(page.getByTestId('kn-comment-thread-submit-button')).toBeDisabled();
    // No one-click clear button that would drop the draft.
    await expect(
      thread(page).getByTestId('kn-comment-thread-form').getByRole('button'),
    ).toHaveCount(1);
    await input.fill('x'.repeat(5000));
    await expect(page.getByTestId('kn-comment-thread-input-error')).toHaveText('');
  });

  test('asks before closing the story drawer with a typed comment', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await openStory(page, owner.api, project, story.uid);

    await page.getByTestId('kn-comment-thread-input').fill('Unsent');
    await page.getByTestId('kn-story-detail-close-button').click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Discard changes?' });
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByTestId('kn-comment-thread-input')).toHaveValue('Unsent');
  });

  test('keeps the drawer keyboard usable around comments', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const comment = await postComment(owner.api, project, `stories/${story.id}`, uniq('note'));
    await openStory(page, owner.api, project, story.uid);
    const drawer = page.getByTestId('kn-story-detail');

    const discard = page.getByRole('dialog').filter({ hasText: 'Discard changes?' });
    await openMenuItem(page, comment.id, 'edit');
    const input = drawer.getByTestId(`kn-comment-${comment.id}-edit-input`);
    await input.press('Escape');
    await expect(input).toHaveCount(0);
    await expect(drawer).toBeVisible();

    await openMenuItem(page, comment.id, 'edit');
    await input.fill('Pending edit');
    await input.press('Escape');
    await discard.getByRole('button', { name: 'Discard' }).click();
    await expect(discard).toHaveCount(0);
    await expect(input).toHaveCount(0);
    await expect(drawer.getByTestId(`kn-comment-${comment.id}-menu`)).toBeFocused();

    await openMenuItem(page, comment.id, 'edit');
    await drawer.getByTestId(`kn-comment-${comment.id}-edit-input`).fill('Pending edit');
    await drawer.getByTestId('kn-story-detail-tab-details').click();
    await drawer.getByTestId('kn-story-detail-save-button').click();
    await discard.getByRole('button', { name: 'Keep editing' }).click();
    await expect(discard).toHaveCount(0);
    await drawer.getByTestId('kn-story-detail-tab-comments').click();
    await expect(drawer.getByTestId(`kn-comment-${comment.id}-edit-input`)).toHaveValue(
      'Pending edit',
    );

    await drawer.getByTestId(`kn-comment-${comment.id}-edit-input`).click();
    await drawer.getByTestId(`kn-comment-${comment.id}-edit-input`).press('Escape');
    await discard.getByRole('button', { name: 'Discard' }).click();
    await expect(discard).toHaveCount(0);
    await deleteComment(page, drawer, comment.id);
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });

  test('keeps the feature panel comments readable below a long thread', async ({
    page,
    newUser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const feature = await owner.api.createFeature(project.id);
    for (let index = 0; index < 8; index++) {
      await postComment(
        owner.api,
        project,
        `features/${feature.id}`,
        `Line one ${index}
Line two`,
      );
    }

    for (const api of [owner.api, tm.api]) {
      await openAs(page, api, `/projects/${project.id}/features`);
      await page.getByTestId(`kn-feature-row-${feature.uid}-open`).click();
      const panel = page.getByTestId('kn-feature-detail');
      await expect(panel.getByTestId('kn-feature-detail-tab-comments')).toContainText('8');
      await panel.getByTestId('kn-feature-detail-tab-comments').click();
      await expect(panel.getByTestId('kn-comment-thread-title')).toHaveText('Comments (8)');
      await expect(panel.getByTestId('kn-feature-detail-close-button')).toBeInViewport();
    }
  });

  test('retries a failed comment list and keeps the drawer keyboard usable', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    let failures = 1;
    await page.route(`**/api/v1/projects/${project.id}/stories/${story.id}/comments`, (route) => {
      if (route.request().method() === 'GET' && failures > 0) {
        failures--;
        return route.fulfill({ status: 500, json: { code: 'UNKNOWN' } });
      }
      return route.fallback();
    });

    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-project-backlog-view-sandbox').click();
    await page.getByTestId(`kn-story-row-${story.uid}-open`).click();
    const drawer = page.getByTestId('kn-story-detail');
    await drawer.getByTestId('kn-story-detail-tab-comments').click();
    await expect(drawer.getByTestId('kn-comment-thread-error')).toBeVisible();
    await expect(drawer.getByTestId('kn-comment-thread-input')).toBeDisabled();
    await drawer.getByTestId('kn-comment-thread-retry-button').click();
    await expect(drawer.getByTestId('kn-comment-thread-empty')).toBeVisible();
    await expect(drawer.getByTestId('kn-comment-thread-input')).toBeEnabled();

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await page.getByTestId('kn-project-backlog-view-backlog').click();
    await expect(page.getByTestId('kn-story-list-BACKLOG-empty')).toBeVisible();
  });
});
