// SPDX-License-Identifier: AGPL-3.0-only
import { Browser, Page } from '@playwright/test';
import { Api, TestProject, TestUser, expect, openAs, test } from './fixtures';

const APP = 'planning-poker';
const storyUrl = (project: TestProject, storyId: number) =>
  `/projects/${project.id}/backlog?story=${storyId}&tab=poker`;
const votesUrl = (project: TestProject) => `/api/v1/projects/${project.id}/poker-votes`;

interface Team {
  project: TestProject;
  owner: { user: TestUser; api: Api };
  po: { user: TestUser; api: Api };
  dev1: { user: TestUser; api: Api };
  dev2: { user: TestUser; api: Api };
  storyId: number;
  storyUid: number;
}

/** A project with a Product Owner and two developers, and an accepted story. */
async function scrumTeam(
  newUser: () => Promise<{ user: TestUser; api: Api }>,
  enable: boolean,
): Promise<Team> {
  const owner = await newUser();
  const [po, dev1, dev2] = [await newUser(), await newUser(), await newUser()];
  const project = await owner.api.createProject();
  const { team } = await owner.api.get<{ team: { id: number } }>(`/api/v1/projects/${project.id}`);
  await owner.api.setRoles(project.id, po.user.id, ['PRODUCT_OWNER']);
  await owner.api.setTeamRole(team.id, dev1.user.id, 'TEAM_MEMBER');
  await owner.api.setTeamRole(team.id, dev2.user.id, 'TEAM_MEMBER');
  const story = await owner.api.createStory(project.id, { name: 'Checkout' });
  await owner.api.acceptStory(project.id, story.id);
  if (enable) {
    await owner.api.post(`/api/v1/projects/${project.id}/apps/${APP}/enable`);
  }
  return { project, owner, po, dev1, dev2, storyId: story.id, storyUid: story.uid };
}

/** Another browser (its own cookies and event stream) on the story's planning poker tab. */
async function browserOf(browser: Browser, baseURL: string, api: Api, path: string) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await openAs(page, api, path);
  await expect(page.getByTestId('kn-poker-panel')).toBeVisible();
  return { context, page };
}

const seat = (page: Page, user: TestUser, part = '') =>
  page.getByTestId(`kn-poker-seat-${user.username}${part}`);

test.describe('planning poker', () => {
  test('two developers vote in their own browsers, neither sees the other card before the reveal, then the Product Owner sets the estimate', async ({
    page,
    browser,
    baseURL,
    newUser,
  }) => {
    const team = await scrumTeam(newUser, true);
    const path = storyUrl(team.project, team.storyId);
    const one = await browserOf(browser, baseURL!, team.dev1.api, path);
    const two = await browserOf(browser, baseURL!, team.dev2.api, path);

    await test.step('the developers see that no vote is open and cannot open one', async () => {
      await expect(one.page.getByTestId('kn-poker-empty')).toBeVisible();
      await expect(one.page.getByTestId('kn-poker-open-button')).toHaveCount(0);
    });

    await test.step('the Product Owner opens a vote, the developers get the deck live', async () => {
      await openAs(page, team.po.api, path);
      await page.getByTestId('kn-poker-open-button').click();
      await expect(page.getByTestId('kn-poker-round-state')).toHaveAttribute(
        'data-round-state',
        'VOTING',
      );
      await expect(page.getByTestId('kn-poker-deck')).toHaveCount(0);
      await expect(one.page.getByTestId('kn-poker-deck')).toBeVisible();
      await expect(two.page.getByTestId('kn-poker-deck')).toBeVisible();
      await expect(one.page.getByTestId('kn-poker-reveal-button')).toHaveCount(0);
    });

    await test.step('each developer plays a card; the others only see that they voted', async () => {
      await one.page.getByTestId('kn-poker-card-5').click();
      await expect(one.page.getByTestId('kn-poker-card-5')).toHaveAttribute('aria-pressed', 'true');
      await expect(one.page.getByTestId('kn-poker-my-card')).toContainText('5');
      await expect(seat(two.page, team.dev1.user, '-voted')).toBeVisible();
      await expect(seat(two.page, team.dev1.user, '-voted')).toHaveText('Voted');
      await expect(seat(two.page, team.dev1.user, '-card')).toHaveCount(0);
      await expect(seat(page, team.dev1.user, '-voted')).toBeVisible();
      await two.page.getByTestId('kn-poker-card-8').click();
      await expect(seat(one.page, team.dev2.user, '-voted')).toBeVisible();
      await expect(seat(one.page, team.dev2.user, '-voted')).toHaveText('Voted');
      await expect(seat(page, team.dev2.user, '-voted')).toHaveText('Voted');
      await expect(seat(two.page, team.dev2.user, '-voted')).toHaveText('Voted 8');
      await expect(seat(page, team.dev1.user, '-card')).toHaveCount(0);
    });

    await test.step('the API gives another member no card before the reveal', async () => {
      const [vote] = await team.dev2.api.get<
        { myCard: string; rounds: { votes: { card: string | null }[] }[] }[]
      >(votesUrl(team.project));
      expect(vote.myCard).toBe('8');
      expect(vote.rounds[0].votes.map((card) => card.card)).toEqual([null, null]);
      const response = await team.dev1.api.send(
        'POST',
        `${votesUrl(team.project)}?storyId=${team.storyId}`,
      );
      expect(response.status()).toBe(403);
    });

    await test.step('the Product Owner reveals: every browser shows both cards', async () => {
      await page.getByTestId('kn-poker-reveal-button').click();
      for (const view of [page, one.page, two.page]) {
        await expect(seat(view, team.dev1.user, '-card')).toHaveText('5');
        await expect(seat(view, team.dev2.user, '-card')).toHaveText('8');
      }
      await expect(one.page.getByTestId('kn-poker-deck')).toHaveCount(0);
    });

    await test.step('the Product Owner sets the agreed value as the estimate', async () => {
      await expect(page.getByTestId('kn-poker-estimate-select')).toHaveValue('5');
      await page.getByTestId('kn-poker-estimate-button').click();
      await expect(page.getByTestId('kn-poker-empty')).toBeVisible();
      await expect(page.getByTestId('kn-poker-closed-votes')).toContainText('5');
      await expect(one.page.getByTestId('kn-poker-closed-votes')).toBeVisible();
      const story = await team.po.api.get<{ effort: number; state: string }>(
        `/api/v1/projects/${team.project.id}/stories/${team.storyId}`,
      );
      expect(story).toMatchObject({ effort: 5, state: 'ESTIMATED' });
    });

    await test.step('the developer cannot set the estimate either', async () => {
      const [vote] = await team.dev1.api.get<{ id: number }[]>(
        `${votesUrl(team.project)}?storyId=${team.storyId}`,
      );
      const response = await team.dev1.api.send(
        'POST',
        `${votesUrl(team.project)}/${vote.id}/estimate`,
        { effort: 3 },
      );
      expect(response.status()).toBe(403);
    });

    await one.context.close();
    await two.context.close();
  });

  test('the backlog marks a story with an open vote and opens it on the vote; the tab goes when the app is switched off', async ({
    page,
    newUser,
  }) => {
    const team = await scrumTeam(newUser, true);
    await team.po.api.post(`${votesUrl(team.project)}?storyId=${team.storyId}`);
    await openAs(page, team.dev1.api, `/projects/${team.project.id}/backlog`);
    await page.getByTestId('kn-project-backlog-view-backlog').click();
    const row = page.getByTestId(`kn-story-row-${team.storyUid}`);
    await expect(row.getByTestId('kn-story-row-poker')).toBeVisible();
    await page.getByTestId(`kn-story-row-${team.storyUid}-open`).click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-poker')).toBeVisible();
    await expect(page).toHaveURL(/tab=poker/);
    await expect(page.getByTestId('kn-poker-deck')).toBeVisible();

    await team.owner.api.post(`/api/v1/projects/${team.project.id}/apps/${APP}/disable`);
    await page.reload();
    await expect(page.getByTestId('kn-story-detail')).toBeVisible();
    await expect(page.getByTestId('kn-story-detail-tab-poker')).toHaveCount(0);
    await expect(page.getByTestId('kn-story-detail-tab-panel-details')).toBeVisible();
    await expect(row.getByTestId('kn-story-row-poker')).toHaveCount(0);
    const refused = await team.po.api.send(
      'POST',
      `${votesUrl(team.project)}?storyId=${team.storyId}`,
    );
    expect(refused.status()).toBe(409);
    expect((await refused.json()).code).toBe('APP_DISABLED');
  });
});

test.describe('planning poker rounds, Kanban and planning', () => {
  test('after a reveal the facilitator starts round 2, members vote again, and both rounds are shown with their values', async ({
    page,
    browser,
    baseURL,
    newUser,
  }) => {
    const team = await scrumTeam(newUser, true);
    const vote = await team.po.api.post<{ id: number }>(
      `${votesUrl(team.project)}?storyId=${team.storyId}`,
    );
    const card = (api: Api, value: string) =>
      api.put(`${votesUrl(team.project)}/${vote.id}/card`, { card: value });
    await card(team.dev1.api, '3');
    await card(team.dev2.api, '13');
    const path = storyUrl(team.project, team.storyId);
    await openAs(page, team.po.api, path);
    const one = await browserOf(browser, baseURL!, team.dev1.api, path);

    await page.getByTestId('kn-poker-reveal-button').click();
    await expect(seat(page, team.dev2.user, '-card')).toHaveText('13');
    await page.getByTestId('kn-poker-round-button').click();
    await expect(page.getByTestId('kn-poker-round-state')).toHaveAttribute(
      'data-round-state',
      'VOTING',
    );
    const earlier = page.getByTestId('kn-poker-earlier-round-1');
    await expect(earlier).toContainText('3');
    await expect(earlier).toContainText('13');
    await expect(one.page.getByTestId('kn-poker-earlier-round-1')).toContainText('13');

    await one.page.getByTestId('kn-poker-card-8').click();
    await expect(seat(page, team.dev1.user, '-voted')).toHaveText('Voted');
    await card(team.dev2.api, '8');
    await expect(seat(page, team.dev2.user, '-voted')).toBeVisible();
    await page.getByTestId('kn-poker-reveal-button').click();
    await expect(seat(page, team.dev1.user, '-card')).toHaveText('8');
    await expect(seat(one.page, team.dev2.user, '-card')).toHaveText('8');
    await expect(page.getByTestId('kn-poker-earlier-round-1')).toContainText('13');
    await page.reload();
    await expect(page.getByTestId('kn-poker-round')).toContainText('2');
    await expect(page.getByTestId('kn-poker-earlier-round-1')).toContainText('13');
    await one.context.close();
  });

  test('a vote is opened from the Kanban board and closed without estimate', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const dev = await newUser();
    const project = await owner.api.createProject({ type: 'KANBAN' });
    const { team } = await owner.api.get<{ team: { id: number } }>(
      `/api/v1/projects/${project.id}`,
    );
    await owner.api.setTeamRole(team.id, dev.user.id, 'TEAM_MEMBER');
    const story = await owner.api.createStory(project.id, { name: 'Refund' });
    await owner.api.acceptStory(project.id, story.id);
    await owner.api.post(`/api/v1/projects/${project.id}/apps/${APP}/enable`);
    await openAs(page, owner.api, `/projects/${project.id}/kanban`);
    const card = page.getByTestId(`kn-kanban-story-${story.uid}`);
    await expect(card).toBeVisible();
    await expect(page.getByTestId(`kn-kanban-story-${story.uid}-poker`)).toHaveCount(0);

    await page.getByTestId(`kn-kanban-story-${story.uid}-open`).click();
    await page.getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-poker-button').click();
    await expect(page).toHaveURL(/tab=poker/);
    await page.getByTestId('kn-poker-open-button').click();
    await expect(page.getByTestId('kn-poker-round-state')).toBeVisible();
    await expect(page.getByTestId(`kn-kanban-story-${story.uid}-poker`)).toBeVisible();

    const [vote] = await dev.api.get<{ id: number }[]>(
      `/api/v1/projects/${project.id}/poker-votes`,
    );
    await dev.api.put(`/api/v1/projects/${project.id}/poker-votes/${vote.id}/card`, { card: '5' });
    await expect(seat(page, dev.user, '-voted')).toBeVisible();

    await page.getByTestId('kn-poker-close-button').click();
    await expect(page.getByTestId('kn-poker-empty')).toBeVisible();
    await expect(page.getByTestId(`kn-poker-closed-vote-${vote.id}`)).toBeVisible();
    await expect(page.getByTestId(`kn-kanban-story-${story.uid}-poker`)).toHaveCount(0);
    const saved = await owner.api.get<{ effort: number | null; state: string }>(
      `/api/v1/projects/${project.id}/stories/${story.id}`,
    );
    expect(saved).toMatchObject({ effort: null, state: 'ACCEPTED' });
  });

  test('the planning marks a story with an open vote and opens it on the vote', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    await owner.api.generateSprints(project.id, release.id);
    const story = await owner.api.readyStory(project.id, { effort: 3 });
    await owner.api.post(`/api/v1/projects/${project.id}/apps/${APP}/enable`);
    await owner.api.post(`/api/v1/projects/${project.id}/poker-votes?storyId=${story.id}`);
    await openAs(page, owner.api, `/projects/${project.id}/planning`);
    const backlog = page.getByTestId('kn-project-planning-backlog-list');
    await expect(backlog.getByTestId(`kn-plan-story-${story.uid}-poker`)).toBeVisible();
    await page.getByTestId(`kn-plan-story-${story.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-poker')).toBeVisible();
    await expect(page.getByTestId('kn-poker-reveal-button')).toBeVisible();
  });
});

test.describe('planning poker while the app is off', () => {
  test('the tab is hidden and opening a vote is refused', async ({ page, newUser }) => {
    const team = await scrumTeam(newUser, false);
    await openAs(page, team.po.api, storyUrl(team.project, team.storyId));
    await expect(page.getByTestId('kn-story-detail')).toBeVisible();
    await expect(page.getByTestId('kn-story-detail-tab-details')).toBeVisible();
    await expect(page.getByTestId('kn-story-detail-tab-poker')).toHaveCount(0);
    await expect(page.getByTestId('kn-poker-panel')).toHaveCount(0);
    const refused = await team.po.api.send(
      'POST',
      `${votesUrl(team.project)}?storyId=${team.storyId}`,
    );
    expect(refused.status()).toBe(409);
    expect((await refused.json()).code).toBe('APP_DISABLED');
  });
});
