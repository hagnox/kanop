// SPDX-License-Identifier: AGPL-3.0-only
import { Browser, Page } from '@playwright/test';
import { EVENTS_URL } from '../src/app/core/events/wire';
import {
  Api,
  TestProject,
  TestUser,
  expect,
  notification,
  openAs,
  test,
  today,
  uniq,
} from './fixtures';

/**
 * Live screens on the packaged jar: A watches, B changes things from another browser (its own
 * session, its own stream) or through the API; A's screens follow without a reload.
 */

interface Story {
  id: number;
  uid: number;
  name: string;
}

const backlogUrl = (project: TestProject) => `/projects/${project.id}/backlog`;
const fullName = (user: TestUser) => `${user.firstName} ${user.lastName}`;

/** Opens `path` as the user of `api` once their event stream is open (no change is missed). */
async function openLive(page: Page, api: Api, path: string): Promise<void> {
  const stream = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(EVENTS_URL),
  );
  await openAs(page, api, path);
  expect((await stream).status()).toBe(200);
  // A reload would drop this flag: the screen must follow without one.
  await page.evaluate(() => ((window as unknown as { knNoReload: boolean }).knNoReload = true));
}

const notReloaded = (page: Page) =>
  page.evaluate(() => (window as unknown as { knNoReload?: boolean }).knNoReload === true);

async function otherBrowser(browser: Browser, api: Api, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openLive(page, api, path);
  return { context, page };
}

/** Row test ids of a backlog window, in their order on screen. */
const rows = (page: Page, bucket: 'SANDBOX' | 'BACKLOG') =>
  page
    .getByTestId(`kn-story-list-${bucket}`)
    .locator(':scope > li[data-testid]')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-testid')));

function updateStory(api: Api, project: TestProject, story: Story, name: string) {
  return api.put(`/api/v1/projects/${project.id}/stories/${story.id}`, {
    name,
    description: '',
    notes: '',
    type: 'USER_STORY',
    featureId: null,
    dependsOnId: null,
    businessValue: 0,
    origin: null,
    affectVersion: null,
  });
}

/** B owns the project (team owner: PO + SM); A is its Product Owner, so A edits stories too. */
async function setUp(newUser: () => Promise<{ user: TestUser; api: Api }>) {
  const a = await newUser();
  const b = await newUser();
  const project = await b.api.createProject({ privateProject: true });
  await b.api.setRoles(project.id, a.user.id, ['PRODUCT_OWNER']);
  return { a, b, project };
}

test.describe('real-time screens', () => {
  test('the backlog follows the stories another user creates, ranks and accepts', async ({
    browser,
    page,
    newUser,
  }) => {
    const { a, b, project } = await setUp(newUser);
    await openLive(page, a.api, backlogUrl(project));
    await expect(page.getByTestId('kn-project-backlog-view-sandbox')).toContainText('(0)');
    const other = await otherBrowser(browser, b.api, backlogUrl(project));

    const first = uniq('first');
    await test.step('B creates a story in their browser', async () => {
      await other.page.getByTestId('kn-project-backlog-create-story-button').click();
      await other.page.getByTestId('kn-story-create-name-input').fill(first);
      await other.page.getByTestId('kn-story-create-submit-button').click();
      await expect(page.getByTestId('kn-story-list-SANDBOX').getByText(first)).toBeVisible();
      await expect(page.getByTestId('kn-project-backlog-view-sandbox')).toContainText('(1)');
    });
    const [created] = await b.api.listStories(project.id, 'SANDBOX');

    const second = await b.api.createStory(project.id);
    await test.step('a second story lands after it, then moves first when B ranks it', async () => {
      await expect
        .poll(() => rows(page, 'SANDBOX'))
        .toEqual([`kn-story-row-${created.uid}`, `kn-story-row-${second.uid}`]);
      await b.api.put(`/api/v1/projects/${project.id}/stories/${second.id}/rank`, { rank: 1 });
      await expect
        .poll(() => rows(page, 'SANDBOX'))
        .toEqual([`kn-story-row-${second.uid}`, `kn-story-row-${created.uid}`]);
    });

    await test.step('an accepted story leaves the sandbox for the backlog', async () => {
      await b.api.acceptStory(project.id, created.id);
      await expect.poll(() => rows(page, 'SANDBOX')).toEqual([`kn-story-row-${second.uid}`]);
      await expect(page.getByTestId('kn-project-backlog-view-backlog')).toContainText('(1)');
      await page.getByTestId('kn-project-backlog-view-backlog').click();
      await expect.poll(() => rows(page, 'BACKLOG')).toEqual([`kn-story-row-${created.uid}`]);
    });

    expect(await notReloaded(page)).toBe(true);
    await other.context.close();
  });

  test('the open story follows comments, edits and its deletion by another user', async ({
    browser,
    page,
    newUser,
  }) => {
    const { a, b, project } = await setUp(newUser);
    const story = (await b.api.createStory(project.id)) as Story;
    await openLive(page, a.api, backlogUrl(project));
    await page.getByTestId(`kn-story-row-${story.uid}-open`).click();
    const drawer = page.getByTestId('kn-story-detail');
    await expect(drawer).toBeVisible();
    await drawer.getByTestId('kn-story-detail-tab-comments').click();
    await expect(drawer.getByTestId('kn-comment-thread-title')).toBeVisible();
    await expect(drawer.getByTestId('kn-comment-thread-loading')).toHaveCount(0);

    await test.step('B comments on the story A has open', async () => {
      const other = await otherBrowser(
        browser,
        b.api,
        `${backlogUrl(project)}?story=${story.id}&tab=comments`,
      );
      const body = uniq('comment');
      const thread = other.page.getByTestId('kn-comment-thread');
      await expect(thread.getByTestId('kn-comment-thread-loading')).toHaveCount(0);
      await thread.getByTestId('kn-comment-thread-input').fill(body);
      await thread.getByTestId('kn-comment-thread-submit-button').click();
      const row = drawer.locator('li[data-testid^="kn-comment-"]').filter({ hasText: body });
      await expect(row).toBeVisible();
      await expect(row).toContainText(fullName(b.user));
      await expect(drawer.getByTestId('kn-story-detail-tab-comments')).toContainText('1');
      await other.context.close();
    });

    const nameInput = drawer.getByTestId('kn-story-detail-name-input');
    await test.step("B renames the story while A's form is dirty: A keeps the text", async () => {
      await drawer.getByTestId('kn-story-detail-tab-details').click();
      await nameInput.fill('A draft');
      const theirs = uniq('renamed');
      await updateStory(b.api, project, story, theirs);
      const notice = drawer.getByTestId('kn-story-detail-remote-change');
      await expect(notice).toBeVisible();
      await expect(notice).toContainText(`Changed by ${fullName(b.user)}.`);
      await expect(drawer.getByTestId('kn-story-detail-name')).toHaveText(theirs);
      await expect(nameInput).toHaveValue('A draft');

      await drawer.getByTestId('kn-story-detail-remote-change-reload').click();
      await expect(nameInput).toHaveValue(theirs);
      await expect(notice).toHaveCount(0);
    });

    await test.step("a clean form takes B's next change at once", async () => {
      const again = uniq('again');
      await updateStory(b.api, project, story, again);
      await expect(nameInput).toHaveValue(again);
      await expect(drawer.getByTestId('kn-story-detail-remote-change')).toHaveCount(0);
    });

    await test.step("B deletes the open story: A's drawer closes with a notice", async () => {
      await b.api.delete(`/api/v1/projects/${project.id}/stories/${story.id}`);
      await expect(drawer).toHaveCount(0);
      await expect(
        notification(page, `${fullName(b.user)} deleted ${project.pkey}-${story.uid}.`),
      ).toBeVisible();
      await expect(page).not.toHaveURL(/story=/);
      await expect(page.getByTestId(`kn-story-row-${story.uid}`)).toHaveCount(0);
    });

    expect(await notReloaded(page)).toBe(true);
  });

  test('A follows the project rename, then loses access and goes back to the projects', async ({
    page,
    newUser,
  }) => {
    const { a, b, project } = await setUp(newUser);
    await openLive(page, a.api, backlogUrl(project));
    await expect(page.getByTestId('kn-project-name')).toHaveText(project.name);

    await test.step("B renames the project: A's header follows", async () => {
      const renamed = uniq('renamed');
      await b.api.put(`/api/v1/projects/${project.id}`, {
        name: renamed,
        description: '',
        startDate: today(),
        privateProject: true,
        planningPoker: 'FIBONACCI',
      });
      await expect(page.getByTestId('kn-project-name')).toHaveText(renamed);
      expect(await notReloaded(page)).toBe(true);
    });

    await test.step('B removes A from the private project', async () => {
      await b.api.delete(`/api/v1/projects/${project.id}/members/${a.user.id}`);
      await expect(page).toHaveURL(/\/projects$/);
      await expect(
        notification(page, `You no longer have access to project ${project.pkey}.`),
      ).toBeVisible();
    });
  });

  test('the members page follows the roles B changes', async ({ page, newUser }) => {
    const { a, b, project } = await setUp(newUser);
    const c = await newUser();
    await b.api.setRoles(project.id, c.user.id, ['TEAM_MEMBER']);
    await openLive(page, a.api, `/projects/${project.id}/members`);
    const row = page.getByTestId(`kn-project-members-row-${c.user.username}`);
    await expect(row.getByTestId('kn-project-members-team-role-badge')).toHaveText('Team member');

    await test.step('B makes C Scrum Master: A sees the new team role', async () => {
      await b.api.setRoles(project.id, c.user.id, ['SCRUM_MASTER']);
      await expect(row.getByTestId('kn-project-members-team-role-badge')).toHaveText(
        'Scrum Master',
      );
    });

    await test.step('B adds D, then removes C: the rows follow', async () => {
      const d = await newUser();
      await b.api.setRoles(project.id, d.user.id, ['STAKEHOLDER']);
      const added = page.getByTestId(`kn-project-members-row-${d.user.username}`);
      await expect(added.getByTestId('kn-project-members-role-badge')).toHaveText('Stakeholder');
      await b.api.delete(`/api/v1/projects/${project.id}/members/${c.user.id}`);
      await expect(row).toHaveCount(0);
    });

    expect(await notReloaded(page)).toBe(true);
  });

  async function deletedWhileIn(page: Page, b: { api: Api }, project: TestProject) {
    await b.api.delete(`/api/v1/projects/${project.id}`);
    await expect(page).toHaveURL(/\/projects$/);
    await expect(notification(page, `Project ${project.pkey} was deleted.`)).toBeVisible();
    await expect(page.getByTestId('kn-project-name')).toHaveCount(0);
  }

  test('a project deleted while A works in it sends A back to the projects', async ({
    page,
    newUser,
  }) => {
    const { a, b, project } = await setUp(newUser);
    await openLive(page, a.api, backlogUrl(project));
    const story = await b.api.createStory(project.id);
    await expect(page.getByTestId(`kn-story-row-${story.uid}`)).toBeVisible();
    await deletedWhileIn(page, b, project);
  });

  test('a project deleted before any change reached A also sends A back', async ({
    page,
    newUser,
  }) => {
    const { a, b, project } = await setUp(newUser);
    await openLive(page, a.api, backlogUrl(project));
    await expect(page.getByTestId('kn-project-name')).toHaveText(project.name);
    await deletedWhileIn(page, b, project);
  });
});
