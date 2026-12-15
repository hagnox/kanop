// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { Api, expect, openAs, test, uniq } from './fixtures';

interface DocPage {
  id: number;
  reference: string;
  title: string;
}

function createPage(api: Api, projectId: number, title: string, body: string): Promise<DocPage> {
  return api.post<DocPage>(`/api/v1/projects/${projectId}/docs/pages`, { title, body });
}

/** Follows the citing page's link from the details and checks the page opened. */
async function openCitingPage(page: Page, projectKey: string, cited: DocPage) {
  const link = page.getByTestId(`kn-doc-backlink-${cited.id}-link`);
  const path = new RegExp(`/projects/${projectKey}/docs/${cited.id}$`);
  await expect(link).toHaveAttribute('href', path);
  await link.click();
  await expect(page).toHaveURL(path);
  await expect(page.getByTestId('kn-doc-page-title')).toHaveText(cited.title);
}

test.describe('pages citing an item', () => {
  test('the story details list the readable pages citing the story, live, with a link to each', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const outsider = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const reference = `${project.pkey}-${story.uid}`;
    const guide = await createPage(owner.api, project.id, uniq('Guide'), `Ships ${reference}.`);
    // A page of a project the owner cannot read cites the story too: it stays hidden.
    const hidden = await outsider.api.createProject();
    const secret = await createPage(outsider.api, hidden.id, uniq('Secret'), `See ${reference}`);

    await openAs(page, owner.api, `/projects/${project.id}/backlog?story=${story.id}&tab=docs`);
    const panel = page.getByTestId('kn-story-detail-tab-panel-docs');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId(`kn-doc-backlink-${guide.id}-link`)).toHaveText(guide.title);
    await expect(panel.getByTestId(`kn-doc-backlink-${guide.id}-reference`)).toHaveText(
      guide.reference,
    );
    await expect(panel.getByTestId(`kn-doc-backlink-${secret.id}`)).toHaveCount(0);

    const notes = await createPage(owner.api, project.id, uniq('Notes'), `Also ${reference}`);
    await expect(panel.getByTestId(`kn-doc-backlink-${notes.id}-link`)).toHaveText(notes.title);
    await expect(page.getByTestId('kn-story-detail-tab-docs')).toContainText('2');
    await expect(panel.getByTestId(`kn-doc-backlink-${secret.id}`)).toHaveCount(0);

    await openCitingPage(page, project.pkey, guide);
  });

  test('a Kanban task lists the page citing it, and the link opens the page', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    const task = await api.createStoryTask(project.id, story.id, { name: uniq('task') });
    const runbook = await createPage(
      api,
      project.id,
      uniq('Runbook'),
      `Step 1 is ${project.pkey}-T${task.uid}`,
    );

    await openAs(page, api, `/projects/${project.id}/kanban?task=${task.id}`);
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
    await page.getByTestId('kn-task-detail-tab-docs').click();
    const panel = page.getByTestId('kn-task-detail-tab-panel-docs');
    await expect(panel.getByTestId(`kn-doc-backlink-${runbook.id}-link`)).toHaveText(runbook.title);
    await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('docs');

    await openCitingPage(page, project.pkey, runbook);
  });

  test('a feature no page cites shows the reference to write', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const feature = await api.createFeature(project.id);

    await openAs(page, api, `/projects/${project.id}/features?feature=${feature.id}`);
    await page.getByTestId('kn-feature-detail-tab-docs').click();
    const panel = page.getByTestId('kn-feature-detail-tab-panel-docs');
    await expect(panel.getByTestId('kn-doc-backlinks-empty')).toBeVisible();
    await expect(panel.getByTestId('kn-doc-backlinks-empty-reference')).toContainText(
      `${project.pkey}-F${feature.uid}`,
    );
    await panel.getByTestId('kn-doc-backlinks-open-docs').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/docs$`));
  });
});
