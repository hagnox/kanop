// SPDX-License-Identifier: AGPL-3.0-only
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import {
  Api,
  TestProject,
  app,
  dialog,
  expect,
  notification,
  openAs,
  test,
  uniq,
} from './fixtures';

const settingsUrl = (project: TestProject) => `/projects/${project.id}/settings/notes-templates`;
const planningUrl = (project: TestProject) => `/projects/${project.id}/planning`;

interface NotesTemplate {
  id: number;
  name: string;
  format: 'MARKDOWN' | 'HTML';
}

/** A project with a release, its sprints, and one done story in the first sprint. */
async function setup(api: Api) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id);
  const [sprint] = await api.generateSprints(project.id, release.id);
  const story = await api.readyStory(project.id, { name: uniq('login') });
  await api.planStory(project.id, story.id, sprint.id);
  await api.activateSprint(project.id, sprint.id);
  await api.doneStory(project.id, story.id);
  const templates = await api.get<NotesTemplate[]>(
    `/api/v1/projects/${project.id}/notes-templates`,
  );
  return { project, release, sprint, story, templates };
}

const preview = (page: Page) => dialog(page).getByTestId('kn-notes-preview');

test.describe('release and sprint notes', () => {
  test('a product owner edits a notes template, then generates, copies and downloads sprint notes', async ({
    page,
    context,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, sprint, story, templates } = await setup(owner.api);
    const markdown = templates.find((template) => template.format === 'MARKDOWN')!;
    await openAs(page, owner.api, settingsUrl(project));

    await expect(page.getByTestId('kn-project-settings-title')).toContainText('Notes templates');
    await expect(page.getByTestId(`kn-notes-template-${markdown.id}-format`)).toHaveText(
      'Markdown',
    );
    await page.getByTestId(`kn-notes-template-${markdown.id}-edit`).click();
    const form = page.getByTestId('kn-notes-template-form');
    await expect(form.getByTestId('kn-notes-template-help')).toContainText('{story.ref}');
    await form.getByTestId('kn-notes-template-header-input').fill('# Sprint {sprint.number} notes');
    await form.getByTestId('kn-notes-template-section-0-line').fill('* {story.name} ({story.ref})');
    await form.getByTestId('kn-notes-template-save').click();
    await expect(notification(page, 'Notes template saved.')).toBeVisible();
    await expect(form).toHaveCount(0);

    await page.goto(app(planningUrl(project)));
    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${sprint.id}-menu-notes`).click();
    await expect(dialog(page).getByTestId('kn-notes-template-select')).toHaveValue(markdown.name);
    await expect(preview(page)).toContainText('# Sprint 1 notes');
    await expect(preview(page)).toContainText(`* ${story.name} (${project.pkey}-${story.uid})`);

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await dialog(page).getByTestId('kn-notes-copy').click();
    await expect(notification(page, 'Notes copied to the clipboard.')).toBeVisible();

    const download = page.waitForEvent('download');
    await dialog(page).getByTestId('kn-notes-download').click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.md$/);
    const text = await readFile((await file.path())!, 'utf8');
    expect(text).toContain(`* ${story.name}`);
  });

  test('a team member reads the templates without editing them and generates release notes', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const { project, release, story, templates } = await setup(owner.api);
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const [first] = templates;
    await openAs(page, member.api, settingsUrl(project));

    await expect(page.getByTestId(`kn-notes-template-${first.id}-name`)).toHaveText(first.name);
    await expect(page.getByTestId('kn-notes-templates-new')).toHaveCount(0);
    await expect(page.getByTestId(`kn-notes-template-${first.id}-edit`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-notes-template-${first.id}-delete`)).toHaveCount(0);
    const toggle = page.getByTestId(`kn-notes-template-${first.id}-toggle`);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId(`kn-notes-template-${first.id}-details`)).toContainText(
      '{story.name}',
    );

    const path = `/api/v1/projects/${project.id}/notes-templates/${first.id}`;
    expect((await member.api.send('DELETE', path)).status()).toBe(403);

    await page.goto(app(planningUrl(project)));
    await page.getByTestId(`kn-release-${release.id}-menu`).click();
    await page.getByTestId(`kn-release-${release.id}-notes`).click();
    await expect(preview(page)).toContainText(story.name);
    await expect(dialog(page).getByTestId('kn-notes-download')).toBeVisible();
  });
});
