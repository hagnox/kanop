// SPDX-License-Identifier: AGPL-3.0-only
import { PNG, dialog, expect, notification, openAs, test, uniq } from './fixtures';
import { openSourceEditor, sideBySideEditor } from './doc-modes';

interface DocPage {
  id: number;
  title: string;
  body: string;
  version: number;
}

interface DocAttachment {
  id: number;
  name: string;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;

test.describe('docs attachments', () => {
  test('a team member uploads a PNG, inserts it in the page and deletes it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const tm = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, tm.user.id, ['TEAM_MEMBER']);
    const doc = await tm.api.post<DocPage>(pages(project.id), {
      title: uniq('Architecture'),
      body: 'The overview:',
    });

    await sideBySideEditor(page);
    await openAs(page, tm.api, `/projects/${project.id}/docs/${doc.id}`);
    const panel = page.getByTestId('kn-doc-attachments');
    await expect(panel.getByTestId('kn-doc-attachments-empty')).toBeVisible();

    await panel.getByTestId('kn-doc-attachments-input').setInputFiles({
      name: 'overview.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(notification(page, 'overview.png attached.')).toBeVisible();
    const [attachment] = await tm.api.get<DocAttachment[]>(
      `${pages(project.id)}/${doc.id}/attachments`,
    );
    const row = panel.getByTestId(`kn-doc-attachment-${attachment.id}`);
    await expect(row).toContainText('overview');
    await expect(panel.getByTestId('kn-doc-attachment-insert-button')).toHaveCount(0);

    await openSourceEditor(page);
    const source = page.getByTestId('kn-doc-editor-source');
    await source.press('End');
    await row.getByTestId('kn-doc-attachment-insert-button').click();
    await expect(source).toHaveValue(`The overview: ![overview.png](attachment:${attachment.id})`);
    const preview = page.getByTestId('kn-doc-editor-preview').locator('img');
    await expect(preview).toHaveAttribute('alt', 'overview.png');
    await expect(preview).toHaveJSProperty('complete', true);
    await page.getByTestId('kn-doc-page-save-button').click();

    const image = page.getByTestId('kn-doc-page-body').locator('img');
    await expect(image).toHaveAttribute('alt', 'overview.png');
    await expect(image).toHaveAttribute('src', /\/attachments\/\d+\/content\?v=/);
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBe(1);

    await row.getByTestId('kn-doc-attachment-delete-button').click();
    await expect(dialog(page)).toContainText('overview.png');
    await dialog(page).getByTestId('kn-confirm-dialog-no').click();
    await expect(row).toBeVisible();
    await row.getByTestId('kn-doc-attachment-delete-button').click();
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(notification(page, 'overview.png deleted.')).toBeVisible();
    await expect(row).toHaveCount(0);
    await expect(panel.getByTestId('kn-doc-attachments-empty')).toBeVisible();
    await expect(page.getByTestId('kn-doc-page-body').locator('img')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-body')).toContainText('overview.png');
  });

  test('a file that is not an image is refused under the field', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), { title: uniq('Notes') });

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    // Named and typed as a PNG: only the server, reading the bytes, can refuse it.
    await page.getByTestId('kn-doc-attachments-input').setInputFiles({
      name: 'fake.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByTestId('kn-doc-attachments-upload-error')).toContainText(
      'This type of file cannot be attached to a page.',
    );
    await expect(page.getByTestId('kn-doc-attachments-empty')).toBeVisible();
  });

  test('a stakeholder sees the attachments without write actions', async ({ page, newUser }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const doc = await owner.api.post<DocPage>(pages(project.id), { title: uniq('Spec') });
    const attachment = await owner.api.upload<DocAttachment>(
      `${pages(project.id)}/${doc.id}/attachments`,
      { kind: 'IMAGE', file: { name: 'flow.png', mimeType: 'image/png', buffer: PNG } },
    );

    await openAs(page, stakeholder.api, `/projects/${project.id}/docs/${doc.id}`);
    const row = page.getByTestId(`kn-doc-attachment-${attachment.id}`);
    await expect(row).toContainText('flow');
    await expect(row.getByTestId('kn-doc-attachment-open-link')).toHaveAttribute(
      'href',
      /\/attachments\/\d+\/content\?v=/,
    );
    await expect(page.getByTestId('kn-doc-attachments-input')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-attachment-delete-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-attachment-insert-button')).toHaveCount(0);
  });
});
