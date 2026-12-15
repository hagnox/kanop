// SPDX-License-Identifier: AGPL-3.0-only
import { TestProject, expect, openAs, projectKey, test } from './fixtures';

const zipFile = (project: TestProject, buffer: Buffer) => ({
  name: `${project.pkey}.zip`,
  mimeType: 'application/zip',
  buffer,
});

test.describe('project import', () => {
  test('an export comes back as a new project with its stories', async ({ page, newUser }) => {
    const owner = await newUser();
    const source = await owner.api.createProject();
    await owner.api.createStory(source.id, { name: 'Story that travels' });
    const zip = await owner.api.exportProject(source.id);

    await openAs(page, owner.api, '/projects');
    await page.getByTestId('kn-projects-import-button').click();
    await expect(page).toHaveURL(/\/projects\/import$/);
    await page.getByTestId('kn-project-import-file-input').setInputFiles(zipFile(source, zip));

    await expect(page.getByTestId('kn-project-import-source')).toContainText(
      'Kanop project export',
    );
    await expect(page.getByTestId('kn-project-import-count-stories')).toContainText('1');
    // The file's key is the source project's, still in use on this instance.
    await expect(page.getByTestId('kn-project-import-pkey-input')).toHaveValue(source.pkey);
    await expect(page.getByTestId('kn-project-import-pkey-error')).toContainText(
      'This project key is already used.',
    );

    const pkey = projectKey();
    await page.getByTestId('kn-project-import-pkey-input').fill(pkey);
    await expect(page.getByTestId('kn-project-import-pkey-error')).not.toContainText(
      'already used',
    );
    await page.getByTestId('kn-project-import-name-input').fill(`${source.name} copy`);
    await page.getByTestId('kn-project-import-submit-button').click();

    await expect(page).toHaveURL(new RegExp(`/projects/${pkey}(/|$)`));
    const projects = await owner.api.get<{ id: number; pkey: string }[]>('/api/v1/projects');
    const imported = projects.find((project) => project.pkey === pkey);
    expect(imported).toBeTruthy();
    const stories = await owner.api.get<{ name: string }[]>(
      `/api/v1/projects/${imported!.id}/stories`,
    );
    expect(stories.map((story) => story.name)).toContain('Story that travels');
  });

  test('a key taken between the preview and the creation is shown on the key field', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const source = await owner.api.createProject();
    const zip = await owner.api.exportProject(source.id);

    await openAs(page, owner.api, '/projects/import');
    await page.getByTestId('kn-project-import-file-input').setInputFiles(zipFile(source, zip));
    await expect(page.getByTestId('kn-project-import-form')).toBeVisible();

    const pkey = projectKey();
    await page.getByTestId('kn-project-import-pkey-input').fill(pkey);
    await expect(page.getByTestId('kn-project-import-pkey-error')).not.toContainText(
      'already used',
    );
    await owner.api.createProject({ pkey });
    await page.getByTestId('kn-project-import-submit-button').click();

    await expect(page.getByTestId('kn-project-import-pkey-error')).toContainText(
      'This project key is already used.',
    );
    await expect(page).toHaveURL(/\/projects\/import$/);
    await expect(page.getByTestId('kn-project-import-submit-button')).toBeEnabled();
  });

  test('a file that is not an export is refused before any preview', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects/import');
    await page.getByTestId('kn-project-import-file-input').setInputFiles({
      name: 'notes.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from('not a zip at all'),
    });
    await expect(page.getByTestId('kn-project-import-upload-error')).toContainText(
      'This file is not a readable project export.',
    );
    await expect(page.getByTestId('kn-project-import-form')).toHaveCount(0);
  });

  test('an iceScrum XML export becomes a project, with what it changes listed', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const pkey = projectKey();
    await openAs(page, api, '/projects/import');
    await page.getByTestId('kn-project-import-file-input').setInputFiles({
      name: 'icescrum.xml',
      mimeType: 'application/xml',
      buffer: Buffer.from(iceScrumExport(pkey)),
    });

    await expect(page.getByTestId('kn-project-import-source')).toContainText('iceScrum export 7.55');
    await expect(page.getByTestId('kn-project-import-count-stories')).toContainText(/(^|\D)1(\D|$)/);
    await expect(page.getByTestId('kn-project-import-warnings')).toContainText(
      'Texts written in Textile are kept as they are',
    );
    await expect(page.getByTestId('kn-project-import-pkey-input')).toHaveValue(pkey);
    await page.getByTestId('kn-project-import-submit-button').click();

    await expect(page).toHaveURL(new RegExp(`/projects/${pkey}(/|$)`));
    const projects = await api.get<{ id: number; pkey: string }[]>('/api/v1/projects');
    const imported = projects.find((project) => project.pkey === pkey);
    const stories = await api.get<{ name: string; description: string }[]>(
      `/api/v1/projects/${imported!.id}/stories`,
    );
    expect(stories).toEqual([
      expect.objectContaining({ name: 'Sign up', description: 'As a Visitor, I sign up.' }),
    ]);
  });
});

const iceScrumExport = (pkey: string) => `<?xml version="1.0" encoding="UTF-8"?>
<export version="7.55"><project id="1"><pkey>${pkey}</pkey><name>Ice ${pkey}</name>
<startDate>2026-03-02 00:00:00.0</startDate>
<preferences><timezone>Europe/Paris</timezone></preferences>
<actors><actor uid="1"><name>Visitor</name></actor></actors>
<stories><story uid="1"><name>Sign up</name><state>3</state>
<description><![CDATA[p. As a A[1-Visitor], I sign up.]]></description></story></stories>
</project></export>`;
