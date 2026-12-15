// SPDX-License-Identifier: AGPL-3.0-only
import { Api, PNG, expect, openAs, test, uniq } from './fixtures';

interface DocPage {
  id: number;
  title: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;

function createPage(api: Api, projectId: number, title: string, body: string): Promise<DocPage> {
  return api.post<DocPage>(pages(projectId), { title, body });
}

test.describe('reading a docs page', () => {
  test('a cited task of a Kanban project opens on the Kanban board', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const story = await api.createStory(project.id);
    await api.acceptStory(project.id, story.id);
    const task = await api.createStoryTask(project.id, story.id, { name: uniq('task') });
    const reference = `${project.pkey}-T${task.uid}`;
    const doc = await createPage(api, project.id, uniq('Runbook'), `First do ${reference}.`);

    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);
    const link = page.getByTestId('kn-markdown-view').getByRole('link', { name: reference });
    await expect(link).toHaveAttribute(
      'href',
      new RegExp(`/projects/${project.pkey}/kanban\\?task=${task.id}$`),
    );
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/kanban\\?task=${task.id}$`));
    await expect(page.getByTestId('kn-task-detail-name')).toHaveText(task.name);
  });

  test('a wide code block scrolls from the keyboard and a deleted image keeps its place', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id, uniq('Ops'), 'draft');
    const image = await api.upload<{ id: number }>(`${pages(project.id)}/${doc.id}/attachments`, {
      kind: 'IMAGE',
      file: { name: 'old.png', mimeType: 'image/png', buffer: PNG },
    });
    const command = `kubectl rollout undo deployment/settlement ${'--flag=value '.repeat(30)}`;
    await api.put(`${pages(project.id)}/${doc.id}`, {
      title: doc.title,
      body: `![Old topology](attachment:${image.id})\n\n\`\`\`sh\n${command}\n\`\`\``,
      baseVersion: doc.version,
    });
    await api.delete(`/api/v1/projects/${project.id}/docs/attachments/${image.id}`);

    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);
    const view = page.getByTestId('kn-markdown-view');
    await expect(view.locator('.kn-md-image-missing')).toContainText('Old topology');
    // Below 1280 px the tree waits in the drawer: the page gets the whole width.
    await expect(page.getByTestId('kn-project-docs-tree-panel')).toHaveCount(0);
    const pagesButton = page.getByTestId('kn-project-docs-tree-button');
    await pagesButton.click();
    const drawer = page.getByRole('dialog', { name: 'Pages' });
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-drawer')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(pagesButton).toBeFocused();

    const code = view.getByRole('region', { name: /code/i });
    await expect(code).toHaveAttribute('tabindex', '0');
    await code.focus();
    await page.keyboard.press('End');
    await expect.poll(() => code.evaluate((pre) => pre.scrollLeft)).toBeGreaterThan(100);
    await page.keyboard.press('Home');
    await expect.poll(() => code.evaluate((pre) => pre.scrollLeft)).toBe(0);
  });

  test('a wide table keeps readable cells and shows that it scrolls', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const columns = Array.from({ length: 14 }, (_, i) => `Column ${i}`);
    const row = columns.map((_, i) => `settlement batch ${i} reconciled`);
    const table = [
      `| ${columns.join(' | ')} |`,
      `|${columns.map(() => '---').join('|')}|`,
      `| ${row.join(' | ')} |`,
    ].join('\n');
    const doc = await createPage(api, project.id, uniq('Batches'), table);

    await page.setViewportSize({ width: 1280, height: 900 });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);
    const region = page.getByTestId('kn-markdown-view').getByRole('region', { name: /table/i });
    await expect(region).toHaveAttribute('tabindex', '0');
    const cell = region.locator('td').first();
    const fontSize = await cell.evaluate((td) => parseFloat(getComputedStyle(td).fontSize));
    expect((await cell.boundingBox())!.width).toBeGreaterThanOrEqual(fontSize * 8 - 1);
    await expect(region).toHaveClass(/kn-md-wide_hidden-end/);
    await expect(region).not.toHaveClass(/kn-md-wide_hidden-start/);

    await region.focus();
    await page.keyboard.press('End');
    await expect(region).toHaveClass(/kn-md-wide_hidden-start/);
    await expect(region).not.toHaveClass(/kn-md-wide_hidden-end/);
  });
});
