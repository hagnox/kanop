// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import { Api, Page, addDays, app, expect, openAs, test, today } from './fixtures';

/** A word no other test uses, so results only hold what this test created. */
const word = () => `w${randomBytes(5).toString('hex')}`;
const field = (page: Page) => page.getByTestId('kn-global-search-input');
const icon = (page: Page) => page.getByTestId('kn-global-search-button');
const result = (page: Page, type: 'story' | 'task' | 'feature' | 'doc_page', id: number) =>
  page.getByTestId(`kn-global-search-result-${type}-${id}`);
const query = (page: Page) => new URL(page.url()).searchParams;

/** Types in the search field, opening it first where it is an icon (inside a project). */
async function search(page: Page, text: string) {
  await expect(icon(page).or(field(page)).filter({ visible: true })).toHaveCount(1);
  if (await icon(page).isVisible()) {
    await icon(page).click();
  }
  await field(page).fill(text);
}

interface DocPage {
  id: number;
  uid: number;
  reference: string;
  title: string;
}

function createPage(api: Api, projectId: number, title: string, body = ''): Promise<DocPage> {
  return api.post<DocPage>(`/api/v1/projects/${projectId}/docs/pages`, { title, body });
}

/** A Scrum project with a running sprint holding a story and its task, and a feature. */
async function project(api: Api, name: string, options: { privateProject?: boolean } = {}) {
  const created = await api.createProject({ privateProject: options.privateProject ?? true });
  const release = await api.createRelease(created.id);
  const sprint = await api.createSprint(created.id, release.id, {
    startDate: today(),
    endDate: addDays(13),
  });
  const story = await api.readyStory(created.id, { name: `Story ${name} page` });
  await api.planStory(created.id, story.id, sprint.id);
  const task = await api.createStoryTask(created.id, story.id, { name: `Task ${name} form` });
  await api.activateSprint(created.id, sprint.id);
  const feature = await api.createFeature(created.id, `Feature ${name}`);
  return { project: created, sprint, story, task, feature };
}

test.describe('global search', () => {
  test('finds a story by its reference and the items by a word, then opens the chosen one', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const text = word();
    const { project: created, story, task, feature } = await project(api, text);
    await openAs(page, api, '/projects');

    await field(page).fill(`${created.pkey}-${story.uid}`);
    await expect(result(page, 'story', story.id)).toContainText(`${created.pkey}-${story.uid}`);
    await expect(page.getByTestId('kn-global-search-group-tasks')).toHaveCount(0);

    await field(page).fill(text.toUpperCase());
    await expect(result(page, 'story', story.id)).toBeVisible();
    await expect(result(page, 'task', task.id)).toContainText(`${created.pkey}-T${task.uid}`);
    await expect(result(page, 'feature', feature.id)).toContainText(feature.name);
    await expect(result(page, 'feature', feature.id)).toContainText(
      `${created.pkey}-F${feature.uid}`,
    );
    await expect(page.getByTestId('kn-global-search-group-stories')).toHaveAttribute(
      'aria-label',
      'Stories',
    );

    await field(page).fill(`${created.pkey}-F${feature.uid}`);
    await expect(result(page, 'feature', feature.id)).toBeVisible();
    await expect(page.getByTestId('kn-global-search-group-stories')).toHaveCount(0);
    await result(page, 'feature', feature.id).click();
    await expect(page).toHaveURL(
      new RegExp(`/projects/${created.pkey}/features\\?feature=${feature.id}$`),
    );
    await expect(page.getByTestId('kn-feature-detail-name')).toHaveText(feature.name);
    await expect(page.getByTestId('kn-feature-detail-uid')).toHaveText(
      `${created.pkey}-F${feature.uid}`,
    );
    await expect(page.getByTestId('kn-global-search-panel')).toHaveCount(0);
  });

  test('never shows a private project of another user, and answers its references like unknown ones', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const { api: other } = await newUser();
    const text = word();
    const mine = await project(api, text);
    const hidden = await project(other, text);
    const shared = await project(other, text, { privateProject: false });
    const minePage = await createPage(api, mine.project.id, `Notes ${text}`);
    const hiddenPage = await createPage(other, hidden.project.id, `Notes ${text}`);
    await openAs(page, api, `/projects/${mine.project.id}/backlog`);

    await search(page, text);
    await expect(result(page, 'story', mine.story.id)).toBeVisible();
    await expect(result(page, 'story', shared.story.id)).toBeVisible();
    await expect(page.getByTestId('kn-global-search-results')).not.toContainText(
      hidden.project.pkey,
    );
    await expect(result(page, 'story', hidden.story.id)).toHaveCount(0);
    await expect(result(page, 'task', hidden.task.id)).toHaveCount(0);
    await expect(result(page, 'feature', hidden.feature.id)).toHaveCount(0);
    await expect(result(page, 'doc_page', minePage.id)).toBeVisible();
    await expect(result(page, 'doc_page', hiddenPage.id)).toHaveCount(0);

    await field(page).fill(`${hidden.project.pkey}-${hidden.story.uid}`);
    await expect(page.getByTestId('kn-global-search-empty')).toBeVisible();
    await field(page).fill(`Q${hidden.project.pkey}-${hidden.story.uid}`);
    await expect(page.getByTestId('kn-global-search-empty')).toBeVisible();
    await field(page).fill(hiddenPage.reference);
    await expect(page.getByTestId('kn-global-search-empty')).toBeVisible();
  });

  test('finds a documentation page by its reference or a word of its body, then opens it', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const text = word();
    const created = await api.createProject();
    const guide = await createPage(
      api,
      created.id,
      'Install guide',
      `Run the ${text} script first.`,
    );
    await openAs(page, api, '/projects');

    await field(page).fill(guide.reference.toLowerCase());
    await expect(page.getByTestId('kn-global-search-group-pages')).toHaveAttribute(
      'aria-label',
      'Documentation pages',
    );
    await expect(result(page, 'doc_page', guide.id)).toContainText(guide.reference);
    await expect(page.getByTestId('kn-global-search-group-stories')).toHaveCount(0);

    await field(page).fill(text.toUpperCase());
    await expect(result(page, 'doc_page', guide.id)).toContainText('Install guide');
    await result(page, 'doc_page', guide.id).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${created.pkey}/docs/${guide.id}$`));
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Install guide');
    await expect(page.getByTestId('kn-global-search-panel')).toHaveCount(0);

    // From outside a project with the keyboard: the shell changes under the list, which stays closed.
    await page.goto(app('projects'));
    await expect(field(page)).toBeVisible();
    await page.locator('body').press('/');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type(guide.reference);
    await expect(result(page, 'doc_page', guide.id)).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(result(page, 'doc_page', guide.id)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/projects/${created.pkey}/docs/${guide.id}$`));
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Install guide');
    await page.waitForTimeout(1000);
    await expect(page.getByTestId('kn-global-search-panel')).toHaveCount(0);
  });

  test('finds a word of a description with its excerpt, filters by type and project, and reads more', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const text = word();
    const here = await api.createProject();
    const elsewhere = await api.createProject();
    const described = await api.post<{ id: number }>(`/api/v1/projects/${here.id}/stories`, {
      name: 'Sign-in',
      type: 'USER_STORY',
      description: `As a visitor I sign in with **${text}** and <b>one</b> account.`,
      notes: '',
      businessValue: 0,
      featureId: null,
      dependsOnId: null,
    });
    const named = [];
    for (let index = 1; index <= 5; index++) {
      named.push(await api.createStory(here.id, { name: `${text} report ${index}` }));
    }
    const other = await api.createStory(elsewhere.id, { name: `${text} elsewhere` });
    const guide = await createPage(api, here.id, 'Identity', `The provider is ${text}.`);
    await openAs(page, api, `/projects/${here.id}/backlog`);

    await search(page, text);
    await expect(result(page, 'story', other.id)).toBeVisible();
    await expect(
      page
        .getByTestId('kn-global-search-group-stories')
        .locator('[data-testid^="kn-global-search-result-story-"]'),
    ).toHaveCount(5);
    await expect(result(page, 'story', described.id)).toHaveCount(0);
    await page.getByTestId('kn-global-search-more-stories').click();
    await expect(result(page, 'story', described.id)).toBeVisible();
    await expect(page.getByTestId(`kn-global-search-excerpt-story-${described.id}`)).toHaveText(
      `As a visitor I sign in with ${text} and one account.`,
    );
    await expect(page.getByTestId('kn-global-search-more-stories')).toHaveCount(0);
    await expect(page.getByTestId(`kn-global-search-excerpt-doc_page-${guide.id}`)).toHaveText(
      `The provider is ${text}.`,
    );

    await page.getByTestId('kn-global-search-type-doc_page').click();
    await expect(page.getByTestId('kn-global-search-group-stories')).toHaveCount(0);
    await expect(result(page, 'doc_page', guide.id)).toBeVisible();

    await page.getByTestId('kn-global-search-type-all').click();
    await expect(result(page, 'story', other.id)).toBeVisible();
    await page.getByTestId('kn-global-search-here-filter').click();
    await expect(page.getByTestId('kn-global-search-here-filter')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(result(page, 'story', other.id)).toHaveCount(0);
    await expect(result(page, 'story', named[4].id)).toBeVisible();
  });

  test('shows a plain-text excerpt for a word found only in a code block, Mermaid included', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const text = word();
    const fence = '`'.repeat(3);
    const created = await api.createProject();
    const flow = await createPage(
      api,
      created.id,
      'Order flow',
      `Three steps.\n\n${fence}mermaid\nflowchart LR\n  Basket --> ${text}\n${fence}\n`,
    );
    const markup = await createPage(
      api,
      created.id,
      'Markup',
      `Rendered as:\n\n${fence}html\n<b class="${text}">bold</b>\n${fence}`,
    );
    await openAs(page, api, '/projects');

    await field(page).fill(text);
    const flowExcerpt = page.getByTestId(`kn-global-search-excerpt-doc_page-${flow.id}`);
    await expect(flowExcerpt).toHaveText(`Three steps. mermaid flowchart LR Basket --> ${text}`);
    const markupExcerpt = page.getByTestId(`kn-global-search-excerpt-doc_page-${markup.id}`);
    await expect(markupExcerpt).toHaveText(`Rendered as: html b class="${text}" bold b`);
    await expect(markupExcerpt.locator('*')).toHaveCount(0);

    // Both words must match, so only this page answers; the excerpt starts at the language word.
    await field(page).fill(`mermaid ${text}`);
    await expect(flowExcerpt).toHaveText(`Three steps. mermaid flowchart LR Basket --> ${text}`);
    await expect(result(page, 'doc_page', markup.id)).toHaveCount(0);
  });

  test('works with the keyboard only and opens a task on the task board', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const text = word();
    const { project: created, story, task } = await project(api, text);
    await openAs(page, api, `/projects/${created.id}/backlog`);
    await expect(page.getByTestId('kn-project-backlog-tab')).toBeVisible();

    await page.locator('body').press('/');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type(text);
    await expect(result(page, 'task', task.id)).toBeVisible();
    await expect(field(page)).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('ArrowDown');
    await expect(result(page, 'story', story.id)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(result(page, 'task', task.id)).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(
      new RegExp(`/projects/${created.pkey}/board\\?task=${task.id}&sprint=S\\d+$`),
    );
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    expect(query(page).get('task')).toBe(String(task.id));

    await field(page).click();
    await expect(field(page)).toBeFocused();
    await page.keyboard.type(text);
    await expect(result(page, 'story', story.id)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('kn-global-search-panel')).toHaveCount(0);
    await expect(field(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(field(page)).toHaveValue('');
  });

  test('stays an open field in a project at 1280 px, next to a long project name', async ({
    page,
    newUser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const { api } = await newUser();
    const created = await api.createProject({
      name: `Plateforme de gestion des demandes de services numériques ${word()}`,
    });
    await openAs(page, api, `/projects/${created.id}/backlog`);

    await expect(field(page)).toBeVisible();
    await field(page).click();
    await expect(field(page)).toBeFocused();
    expect((await field(page).boundingBox())!.width).toBeGreaterThan(160);
  });
});
