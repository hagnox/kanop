// SPDX-License-Identifier: AGPL-3.0-only
import { Browser, Locator, Page } from '@playwright/test';
import { Api, app, TestProject, TestSprint, dialog, expect, openAs, test } from './fixtures';

const boardUrl = (project: TestProject, sprint: TestSprint) =>
  `/projects/${project.id}/retrospective/${sprint.id}`;

async function setup(api: Api, enable = true) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id);
  const sprints = await api.generateSprints(project.id, release.id);
  // A board opens on a sprint in progress or done.
  await api.activateSprint(project.id, sprints[0].id);
  if (enable) {
    await api.post(`/api/v1/projects/${project.id}/apps/retrospective/enable`);
  }
  return { project, sprints };
}

/** A second browser: its own context, so its own session and its own event stream. */
async function secondBrowser(browser: Browser, api: Api, path: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAs(page, api, path);
  return page;
}

const column = (page: Page, key: string) => page.getByTestId(`kn-retrospective-column-${key}`);
const cardWith = (page: Page, key: string, text: string) =>
  column(page, key).locator('kn-retrospective-card').filter({ hasText: text });

/**
 * Opens the action menu of one card and picks an entry by the card's own test ids: the menu of a card that just
 * became an action may still be leaving the overlay with the same option texts.
 */
async function makeAction(page: Page, card: Locator, action: 'urgentTask' | 'story') {
  const id = await card.locator('article').getAttribute('data-testid');
  await page.getByTestId(`${id}-act`).click();
  await page.getByTestId(`${id}-act-${action}`).click();
}

async function addCard(page: Page, key: string, text: string) {
  await page.getByTestId(`kn-retrospective-column-${key}-input`).fill(text);
  await page.getByTestId(`kn-retrospective-column-${key}-add`).click();
  await expect(cardWith(page, key, text)).toBeVisible();
}

test.describe('retrospective board', () => {
  test('the Scrum Master opens the board from the sprint, cards and votes reach another browser without author, and the board closes', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const { project, sprints } = await setup(owner.api);
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);

    await openAs(page, owner.api, `/projects/${project.id}/planning`);
    await page.getByTestId(`kn-sprint-${sprints[0].id}-title`).click();
    await page.getByTestId('kn-sprint-detail-retrospective-button').click();
    await expect(page.getByTestId('kn-retrospective-empty')).toBeVisible();
    await page.getByTestId('kn-retrospective-template-START_STOP_CONTINUE').click();
    await page.getByTestId('kn-retrospective-open').click();
    await expect(page.getByTestId('kn-retrospective-state')).toHaveText('Open');
    await expect(column(page, 'stop')).toBeVisible();

    const other = await secondBrowser(browser, member.api, boardUrl(project, sprints[0]));
    await expect(other.getByTestId('kn-retrospective-votes-left')).toHaveText('3 of 3 votes left');
    await addCard(other, 'stop', 'Long stand-ups');
    await expect(cardWith(other, 'stop', 'Long stand-ups').getByText('Yours')).toBeVisible();

    const seen = cardWith(page, 'stop', 'Long stand-ups');
    await expect(seen).toBeVisible();
    await expect(seen.getByText('Yours')).toHaveCount(0);
    await expect(seen.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(seen).not.toContainText(member.user.lastName);

    await seen.getByRole('button', { name: /Vote for this card/ }).click();
    await expect(page.getByTestId('kn-retrospective-votes-left')).toHaveText('2 of 3 votes left');
    const votes = cardWith(other, 'stop', 'Long stand-ups').getByRole('button', {
      name: /Vote for this card \(1 votes\)/,
    });
    await expect(votes).toBeVisible();
    await expect(other.getByTestId('kn-retrospective-votes-left')).toHaveText('3 of 3 votes left');

    await addCard(page, 'start', 'Pair on reviews');
    await addCard(page, 'continue', 'Demo every Friday');
    await cardWith(page, 'start', 'Pair on reviews').getByRole('button', { name: /Vote/ }).click();
    await cardWith(page, 'continue', 'Demo every Friday')
      .getByRole('button', { name: /Vote/ })
      .click();
    await expect(page.getByTestId('kn-retrospective-votes-left')).toHaveText('0 of 3 votes left');
    await expect(
      cardWith(page, 'stop', 'Long stand-ups').getByRole('button', { name: /Take back/ }),
    ).toBeVisible();
    await expect(cardWith(other, 'start', 'Pair on reviews')).toBeVisible();

    await page.getByTestId('kn-retrospective-close').click();
    await dialog(page).getByRole('button', { name: 'Close the board', exact: true }).click();
    await expect(page.getByTestId('kn-retrospective-state')).toHaveText('Closed');
    await expect(other.getByTestId('kn-retrospective-closed')).toBeVisible();
    await expect(other.getByTestId('kn-retrospective-column-stop-input')).toHaveCount(0);

    const sprint = await owner.api.get<TestSprint & { retrospective: string }>(
      `/api/v1/projects/${project.id}/sprints/${sprints[0].id}`,
    );
    expect(sprint.retrospective).toContain('Long stand-ups (1 vote)');
    expect(sprint.retrospective).not.toContain(member.user.username);
    await other.context().close();
  });

  test('the Scrum Master turns cards into a task of the next sprint and a sandbox story, and closing writes the summary into the sprint', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    await owner.api.post(`/api/v1/projects/${project.id}/retrospectives`, {
      sprintId: sprints[0].id,
    });
    await openAs(page, owner.api, boardUrl(project, sprints[0]));

    await addCard(page, 'improve', 'Slow CI on the main branch');
    await addCard(page, 'ideas', 'A wiki page for the release steps');
    await addCard(page, 'keep', 'Pairnig');
    const typoId = await cardWith(page, 'keep', 'Pairnig')
      .locator('article')
      .getAttribute('data-testid');
    const typo = page.getByTestId(typoId!);
    await typo.getByRole('button', { name: 'Edit' }).click();
    await typo.locator('textarea').fill('Pairing on reviews');
    await typo.getByRole('button', { name: 'Save' }).click();
    await expect(cardWith(page, 'keep', 'Pairing on reviews')).toBeVisible();

    const slow = cardWith(page, 'improve', 'Slow CI on the main branch');
    await makeAction(page, slow, 'urgentTask');
    await expect(slow.locator('[data-kind="TASK"]')).toContainText(`${project.pkey}-T`);
    await expect(slow.getByRole('button', { name: 'Make it an action' })).toHaveCount(0);

    const wiki = cardWith(page, 'ideas', 'A wiki page for the release steps');
    await makeAction(page, wiki, 'story');
    await expect(wiki.locator('[data-kind="STORY"]')).toContainText(
      'A wiki page for the release steps',
    );

    const tasks = await owner.api.get<{ name: string; type: string }[]>(
      `/api/v1/projects/${project.id}/sprints/${sprints[1].id}/tasks`,
    );
    expect(tasks).toContainEqual(
      expect.objectContaining({ name: 'Slow CI on the main branch', type: 'URGENT' }),
    );
    const sandbox = await owner.api.listStories(project.id, 'SANDBOX');
    expect(JSON.stringify(sandbox)).toContain('A wiki page for the release steps');

    await page.getByTestId('kn-retrospective-close').click();
    await dialog(page).getByRole('button', { name: 'Close the board', exact: true }).click();
    await expect(page.getByTestId('kn-retrospective-closed')).toBeVisible();

    await page.getByTestId('kn-page-crumb-planning').click();
    await page.getByTestId(`kn-sprint-${sprints[0].id}-title`).click();
    await page.getByTestId('kn-sprint-detail-tab-notes').click();
    const notes = page.getByTestId('kn-sprint-detail-retrospective');
    await expect(notes).toContainText('Retrospective board (Keep / Improve / Ideas)');
    await expect(notes).toContainText('- Pairing on reviews (no vote)');
    await expect(notes).toContainText(`- Task ${project.pkey}-T`);
    await expect(notes).toContainText(`(sandbox)`);
  });

  test('a stakeholder reads the board without adding cards or voting', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const { project, sprints } = await setup(owner.api);
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    await owner.api.post(`/api/v1/projects/${project.id}/retrospectives`, {
      sprintId: sprints[0].id,
    });
    const board = await owner.api.get<{ id: number }[]>(
      `/api/v1/projects/${project.id}/retrospectives`,
    );
    await owner.api.post(`/api/v1/projects/${project.id}/retrospectives/${board[0].id}/cards`, {
      column: 'keep',
      text: 'Short reviews',
    });

    await openAs(page, stakeholder.api, boardUrl(project, sprints[0]));
    await expect(page.getByTestId('kn-retrospective-readonly')).toBeVisible();
    await expect(cardWith(page, 'keep', 'Short reviews')).toBeVisible();
    await expect(page.getByTestId('kn-retrospective-column-keep-input')).toHaveCount(0);
    await expect(cardWith(page, 'keep', 'Short reviews').getByRole('button')).toHaveCount(0);
  });

  test('switching the app off hides the board and keeps it', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api);
    await owner.api.post(`/api/v1/projects/${project.id}/retrospectives`, {
      sprintId: sprints[0].id,
    });
    await owner.api.post(`/api/v1/projects/${project.id}/apps/retrospective/disable`);
    await openAs(page, owner.api, boardUrl(project, sprints[0]));
    await expect(page.getByTestId('kn-retrospective-app-off')).toBeVisible();

    await owner.api.post(`/api/v1/projects/${project.id}/apps/retrospective/enable`);
    await page.reload();
    await expect(page.getByTestId('kn-retrospective-state')).toHaveText('Open');
  });
});

test.describe('retrospective while the app is off', () => {
  test('the board is refused and hidden, the sprint retrospective text still works', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprints } = await setup(owner.api, false);
    const refused = await owner.api.send('POST', `/api/v1/projects/${project.id}/retrospectives`, {
      sprintId: sprints[0].id,
    });
    expect(refused.status()).toBe(409);
    expect((await refused.json()).code).toBe('APP_DISABLED');

    await openAs(page, owner.api, `/projects/${project.id}/planning`);
    await page.getByTestId(`kn-sprint-${sprints[0].id}-title`).click();
    await expect(page.getByTestId('kn-sprint-detail')).toBeVisible();
    await expect(page.getByTestId('kn-sprint-detail-retrospective-button')).toHaveCount(0);

    await owner.api.put(`/api/v1/projects/${project.id}/sprints/${sprints[0].id}`, {
      goal: sprints[0].goal,
      startDate: sprints[0].startDate,
      endDate: sprints[0].endDate,
      retrospective: 'Keep the demo',
    });
    await page.getByTestId('kn-sprint-detail-tab-notes').click();
    await expect(page.getByTestId('kn-sprint-detail-retrospective')).toHaveText('Keep the demo');

    await page.goto(app(boardUrl(project, sprints[0])));
    await expect(page.getByTestId('kn-retrospective-app-off')).toBeVisible();
  });
});
