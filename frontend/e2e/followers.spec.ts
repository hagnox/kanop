// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import {
  Api,
  TestProject,
  addDays,
  choosePreference,
  expect,
  notification,
  openAs,
  test,
  today,
  uniq,
} from './fixtures';

interface TestFollowers {
  count: number;
  following: boolean;
}

async function openStory(page: Page, api: Api, project: TestProject, uid: number) {
  await openAs(page, api, `/projects/${project.id}/backlog`);
  await page.getByTestId('kn-project-backlog-view-sandbox').click();
  await page.getByTestId(`kn-story-row-${uid}-open`).click();
  await expect(page.getByTestId('kn-story-detail')).toBeVisible();
  await page.getByTestId('kn-story-detail-tab-comments').click();
  await expect(page.getByTestId('kn-comment-thread-loading')).toHaveCount(0);
}

const followers = (api: Api, project: TestProject, storyId: number) =>
  api.get<TestFollowers>(`/api/v1/projects/${project.id}/stories/${storyId}/followers`);

test.describe('story followers', () => {
  test('a member follows and unfollows a story from the drawer header', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const story = await owner.api.createStory(project.id);
    await openStory(page, member.api, project, story.uid);

    const button = page.getByTestId('kn-story-follow-button');
    const count = page.getByTestId('kn-story-follow-count');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(count).toHaveText('1');

    await button.click();
    await expect(notification(page, 'You now follow this story')).toBeVisible();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(count).toHaveText('2');
    expect(await followers(member.api, project, story.id)).toMatchObject({
      count: 2,
      following: true,
    });

    await button.hover();
    const hint = page.getByTestId('kn-story-follow-hint');
    await expect(hint).toContainText('Following · 2 followers');
    await expect(hint).toContainText('Followed by');
    await expect(hint).toContainText(`${owner.user.firstName} ${owner.user.lastName}`);
    await expect(hint).toContainText('you');
    await expect(page.getByTestId('kn-story-follow-summary')).toHaveText(
      /Following · 2 followers\. Followed by .*you/,
    );

    await button.click();
    await expect(notification(page, 'You no longer follow this story')).toBeVisible();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(count).toHaveText('1');
  });

  test('the creator follows their story and a commenter becomes a follower', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const story = await owner.api.createStory(project.id);
    expect(await followers(owner.api, project, story.id)).toMatchObject({
      count: 1,
      following: true,
    });

    await openStory(page, stakeholder.api, project, story.uid);
    const button = page.getByTestId('kn-story-follow-button');
    await expect(button).toHaveAttribute('aria-pressed', 'false');

    await page.getByTestId('kn-comment-thread-input').fill(uniq('note'));
    await page.getByTestId('kn-comment-thread-submit-button').click();
    await expect(notification(page, 'Comment added')).toBeVisible();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('kn-story-follow-count')).toHaveText('2');
  });

  test('an archived project shows a read-only follower count', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    await owner.api.post(`/api/v1/projects/${project.id}/archive`);
    await openStory(page, owner.api, project, story.uid);
    await expect(page.getByTestId('kn-story-follow-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-story-follow-count')).toHaveText('1');
    await expect(page.getByTestId('kn-story-follow-readonly')).toHaveAccessibleName(
      '1 follower. Followed by you',
    );
  });

  test('the mail link opens a story in a running sprint in the drawer and closing drops the param', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await owner.api.readyStory(project.id, { name: uniq('linked') });
    await owner.api.planStory(project.id, story.id, sprint.id);
    await owner.api.activateSprint(project.id, sprint.id);

    await openAs(page, owner.api, `/projects/${project.id}/backlog?story=${story.id}`);
    await expect(page.getByTestId('kn-story-detail-name')).toHaveText(story.name);
    await page.getByTestId('kn-story-detail-close-button').click();
    await expect(page.getByTestId('kn-story-detail')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));

    await openAs(page, owner.api, `/projects/${project.id}/backlog?story=999999999`);
    await expect(notification(page, 'Story not found')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
  });

  test('the email preference persists after a reload', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/notifications');
    await expect(page).toHaveURL(/\/settings\/notifications$/);

    const toggle = page.getByTestId('kn-notification-settings-email-switch');
    await expect(toggle).toBeChecked();
    await expect(page.getByTestId('kn-notification-settings-language-note')).toContainText(
      'English',
    );
    await toggle.click();
    await expect(notification(page, 'Preferences saved')).toBeVisible();
    await expect(toggle).not.toBeChecked();

    await page.reload();
    await expect(page.getByTestId('kn-notification-settings-email-switch')).not.toBeChecked();
    expect(await api.get('/api/v1/me/preferences')).toMatchObject({ emailNotifications: false });
  });

  test('switching the app language updates the server preference', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects');
    await choosePreference(page, 'language', 'fr');
    await expect
      .poll(async () => (await api.get<{ language: string }>('/api/v1/me/preferences')).language)
      .toBe('fr');
  });
});
