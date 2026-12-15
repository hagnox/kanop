// SPDX-License-Identifier: AGPL-3.0-only
import { Api, dialog, expect, openAs, test, uniq } from './fixtures';
import { enterWriteMode, expectClearOfDiagram } from './doc-modes';

interface DocPage {
  id: number;
  body: string;
  version: number;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;

const BODY = [
  '## Flow',
  'Before the diagram.',
  '```mermaid\ngraph TD\n  A[Order] --> B[Payment]\n```',
  'After the diagram.',
].join('\n\n');

function createPage(api: Api, projectId: number): Promise<DocPage> {
  return api.post<DocPage>(pages(projectId), { title: uniq('Flows'), body: BODY });
}

test.describe('docs diagram edit', () => {
  test('a writer changes a mermaid diagram from the page and the text around it stays', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const doc = await createPage(api, project.id);
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}`);

    const body = page.getByTestId('kn-doc-page-body');
    await expect(body.locator('figure img')).toBeVisible();
    await expect(page.getByTestId('kn-markdown-diagram-edit-0')).toHaveCount(0);
    await enterWriteMode(page);
    await page.getByTestId('kn-markdown-diagram-edit-0').click();

    const source = dialog(page).getByTestId('kn-doc-mermaid-source');
    await expect(source).toHaveValue('graph TD\n  A[Order] --> B[Payment]');
    const preview = dialog(page).getByTestId('kn-doc-mermaid-preview');
    await expect(preview.locator('img')).toBeVisible();

    // A syntax error shows in the preview, and the dialog keeps the text to fix.
    await source.fill('graph TD\n  A[Order] -->');
    await expect(dialog(page).getByTestId('kn-doc-mermaid-invalid')).toBeVisible();
    await expect(preview.locator('img')).toBeVisible();

    await source.fill('graph LR\n  A[Order] --> B[Payment] --> C[Receipt]');
    await expect(preview.locator('img')).toBeVisible();
    await dialog(page).getByTestId('kn-doc-mermaid-save').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(body.locator('figure img')).toBeVisible();
    await expect(page.getByTestId('kn-markdown-diagram-edit-0')).toBeFocused();

    const saved = await api.get<DocPage>(`${pages(project.id)}/${doc.id}`);
    expect(saved.body).toBe(
      [
        '## Flow',
        'Before the diagram.',
        '```mermaid\ngraph LR\n  A[Order] --> B[Payment] --> C[Receipt]\n```',
        'After the diagram.',
      ].join('\n\n'),
    );
    expect(saved.version).toBe(doc.version + 1);
  });

  test('the edit button never covers a wide diagram, at any width and in both themes', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const nodes = Array.from({ length: 14 }, (_, i) => `N${i}[Step number ${i}]`).join(' --> ');
    const doc = await api.post<DocPage>(pages(project.id), {
      title: uniq('Wide'),
      body: [
        '## Flow',
        'Before the diagram.',
        `\`\`\`mermaid\ngraph LR\n  ${nodes}\n\`\`\``,
        'After.',
      ].join('\n\n'),
    });
    await openAs(page, api, `/projects/${project.id}/docs/${doc.id}?mode=edit`);
    const figure = page.getByTestId('kn-doc-page-body').locator('figure');
    const button = page.getByTestId('kn-markdown-diagram-edit-0');

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [768, 1280, 1920, 3440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(figure.locator('img')).toBeVisible();
        await expect(button).toBeVisible();
        await expectClearOfDiagram(button, figure);
      }
    }

    // Reached with the keyboard right after the section's pencil, and shown when focused.
    await page.getByTestId('kn-markdown-section-edit-flow').focus();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport();
  });

  test('a reader gets no diagram button', async ({ page, newUser }) => {
    const owner = await newUser();
    const reader = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, reader.user.id, ['STAKEHOLDER']);
    const doc = await createPage(owner.api, project.id);
    await openAs(page, reader.api, `/projects/${project.id}/docs/${doc.id}?mode=edit`);
    await expect(page.getByTestId('kn-doc-page-body').locator('figure img')).toBeVisible();
    await expect(page.getByTestId('kn-markdown-diagram-edit-0')).toHaveCount(0);
  });
});
