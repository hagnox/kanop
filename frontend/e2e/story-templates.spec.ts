// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator, Page } from '@playwright/test';
import {
  TestProject,
  dialog,
  expect,
  notification,
  openAs,
  pickOption,
  test,
  uniq,
  app,
} from './fixtures';

const settingsUrl = (project: TestProject) => `/projects/${project.id}/settings/templates`;
const backlogUrl = (project: TestProject) => `/projects/${project.id}/backlog`;
const form = (page: Page) => page.getByTestId('kn-story-template-form');
const taskName = (page: Page, index: number) =>
  form(page).getByTestId(`kn-story-template-task-${index}-name`);
const storyTaskNames = (page: Page) =>
  page
    .getByTestId('kn-story-tasks-list')
    .locator('[data-testid^="kn-story-task-"][data-testid$="-open"]');

async function expectTaskOrder(page: Page, names: string[]) {
  await expect(form(page).locator('[data-testid$="-name"]')).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(taskName(page, index)).toHaveValue(name);
  }
}

/** Drags a task row by its grip onto the lower edge of `target`. */
async function dragRow(page: Page, handle: Locator, target: Locator) {
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 10, { steps: 5 });
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
  await page.mouse.move(x, to.y + to.height - 4, { steps: 20 });
  await page.mouse.up();
  // The preview is a clone of the row in the same list: wait for it to leave before reading ids.
  await expect(page.locator('.cdk-drag-preview')).toHaveCount(0);
}

test.describe('story template editor', () => {
  test('creates a template with three tasks reordered by drag and by keyboard', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    // Room for the three task rows under the form: the drop point of a drag must be on screen.
    await page.setViewportSize({ width: 1280, height: 1200 });
    await openAs(page, owner.api, settingsUrl(project));
    await expect(page.getByTestId('kn-story-templates-empty')).toBeVisible();

    const name = uniq('tpl');
    const [first, second, third] = [uniq('design'), uniq('build'), uniq('review')];
    await page.getByTestId('kn-story-templates-new').click();
    // The card sits low on the page: an option opened at the bottom edge needs a scroll, which
    // leaves the fixed dropdown behind the pointer for a frame and then closes it.
    await form(page).evaluate((element: HTMLElement) => element.scrollIntoView({ block: 'start' }));
    await form(page).getByTestId('kn-story-template-name-input').fill(name);
    await pickOption(page, 'kn-story-template-type-select', 'Defect');
    await form(page).getByTestId('kn-story-template-description-input').fill('Steps to reproduce');
    await expect(form(page).getByTestId('kn-story-template-tasks-empty')).toBeVisible();
    for (const [index, task] of [first, second, third].entries()) {
      await form(page).getByTestId('kn-story-template-add-task').click();
      await taskName(page, index).fill(task);
    }
    await form(page).getByTestId('kn-story-template-task-0-estimation').fill('2');
    await expectTaskOrder(page, [first, second, third]);

    await dragRow(
      page,
      form(page).getByTestId('kn-story-template-task-0-handle'),
      form(page).getByTestId('kn-story-template-task-2'),
    );
    await expectTaskOrder(page, [second, third, first]);

    await form(page).getByTestId('kn-story-template-task-2-up').focus();
    await page.keyboard.press('Enter');
    await expectTaskOrder(page, [second, first, third]);
    await expect(form(page).getByTestId('kn-story-template-announcer')).toHaveText(
      `${first} moved to position 2 of 3.`,
    );
    await expect(form(page).getByTestId('kn-story-template-task-0-up')).toBeDisabled();
    await expect(form(page).getByTestId('kn-story-template-task-2-down')).toBeDisabled();

    await form(page).getByTestId('kn-story-template-save').click();
    await expect(notification(page, 'Template saved.')).toBeVisible();
    await expect(form(page)).toHaveCount(0);

    const [saved] = await owner.api.listStoryTemplates(project.id);
    expect(saved).toMatchObject({
      name,
      storyType: 'DEFECT',
      description: 'Steps to reproduce',
      tasks: [
        { name: second, estimation: null },
        { name: first, estimation: 2 },
        { name: third, estimation: null },
      ],
    });
    const row = page.getByTestId(`kn-story-template-${saved!.id}`);
    await expect(row.getByTestId(`kn-story-template-${saved!.id}-name`)).toHaveText(name);
    await expect(row).toContainText('Defect');
    await expect(row).toContainText('3 tasks');
  });

  test('edits a template, then deletes it after confirmation', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const names = [uniq('a'), uniq('b'), uniq('c')];
    const template = await owner.api.createStoryTemplate(project.id, names, uniq('tpl'), {
      storyType: 'TECHNICAL',
    });
    await openAs(page, owner.api, settingsUrl(project));

    const row = page.getByTestId(`kn-story-template-${template.id}`);
    await expect(row).toContainText('Technical');
    await expect(row).toContainText('3 tasks');
    await row.getByTestId(`kn-story-template-${template.id}-edit`).click();
    await expect(form(page).getByTestId('kn-story-template-name-input')).toHaveValue(template.name);
    await expectTaskOrder(page, names);

    const renamed = uniq('tpl-renamed');
    const edited = uniq('b-edited');
    await form(page).getByTestId('kn-story-template-name-input').fill(renamed);
    await taskName(page, 1).fill(edited);
    await form(page).getByTestId('kn-story-template-task-2-remove').click();
    await form(page).getByTestId('kn-story-template-task-0-down').focus();
    await page.keyboard.press('Enter');
    await expectTaskOrder(page, [edited, names[0]!]);
    await form(page).getByTestId('kn-story-template-save').click();
    await expect(notification(page, 'Template saved.')).toBeVisible();
    await expect(row.getByTestId(`kn-story-template-${template.id}-name`)).toHaveText(renamed);
    await expect(row).toContainText('2 tasks');
    const [saved] = await owner.api.listStoryTemplates(project.id);
    expect(saved).toMatchObject({
      id: template.id,
      name: renamed,
      storyType: 'TECHNICAL',
      tasks: [{ name: edited }, { name: names[0] }],
    });

    await row.getByTestId(`kn-story-template-${template.id}-delete`).click();
    await expect(dialog(page)).toContainText(`Delete template "${renamed}"?`);
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row).toBeVisible();

    await row.getByTestId(`kn-story-template-${template.id}-delete`).click();
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(notification(page, 'Template deleted.')).toBeVisible();
    await expect(row).toHaveCount(0);
    await expect(page.getByTestId('kn-story-templates-empty')).toBeVisible();
    expect(await owner.api.listStoryTemplates(project.id)).toEqual([]);
  });

  test('a name already taken, whatever its case, shows under the name field', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const existing = await owner.api.createStoryTemplate(project.id, [uniq('task')]);
    await openAs(page, owner.api, settingsUrl(project));
    await expect(page.getByTestId(`kn-story-template-${existing.id}`)).toBeVisible();

    await page.getByTestId('kn-story-templates-new').click();
    const nameInput = form(page).getByTestId('kn-story-template-name-input');
    await nameInput.fill(` ${existing.name.toUpperCase()} `);
    await form(page).getByTestId('kn-story-template-add-task').click();
    await taskName(page, 0).fill(uniq('task'));
    await form(page).getByTestId('kn-story-template-save').click();
    const error = form(page).getByTestId('kn-story-template-name-error');
    await expect(error).toHaveText('A template with this name already exists.');

    const other = uniq('tpl-other');
    await nameInput.fill(other);
    await expect(error).toHaveText('');
    await form(page).getByTestId('kn-story-template-save').click();
    await expect(notification(page, 'Template saved.')).toBeVisible();
    await expect(form(page)).toHaveCount(0);
    expect((await owner.api.listStoryTemplates(project.id)).map((t) => t.name)).toEqual([
      existing.name,
      other,
    ]);
  });
});

test.describe('story creation with a template', () => {
  test('the template fills the type and description and its tasks are created in order', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const names = [uniq('design'), uniq('build'), uniq('review')];
    const template = await owner.api.createStoryTemplate(project.id, names, uniq('tpl'), {
      storyType: 'DEFECT',
      description: 'Steps to reproduce',
    });
    await owner.api.createStoryTemplate(project.id, [uniq('other')]);
    await openAs(page, owner.api, backlogUrl(project));

    const storyName = uniq('story');
    await page.getByTestId('kn-project-backlog-create-story-button').click();
    await page.getByTestId('kn-story-create-name-input').fill(storyName);
    await expect(page.getByTestId('kn-story-create-type-select')).toHaveValue('Story');
    await pickOption(page, 'kn-story-create-template-select', `${template.name} (3)`);
    await expect(page.getByTestId('kn-story-create-type-select')).toHaveValue('Defect');
    await expect(page.getByTestId('kn-story-create-description-input')).toHaveValue(
      'Steps to reproduce',
    );
    await expect(page.getByTestId('kn-story-create-template-tasks')).toHaveText(
      `Creates 3 tasks: ${names.join(', ')}.`,
    );
    await page.getByTestId('kn-story-create-submit-button').click();
    await expect(dialog(page)).toHaveCount(0);

    const list = page.getByTestId('kn-story-list-SANDBOX');
    await expect(list.getByTestId('kn-story-row-name')).toHaveText([storyName]);
    const [story] = await owner.api.listStories(project.id, 'SANDBOX');
    expect(
      await owner.api.get(`/api/v1/projects/${project.id}/stories/${story!.id}`),
    ).toMatchObject({
      type: 'DEFECT',
      description: 'Steps to reproduce',
      templateId: template.id,
    });

    await page.getByTestId(`kn-story-row-${story!.uid}-open`).click();
    await expect(page.getByTestId('kn-story-detail-tab-tasks')).toContainText('3');
    await page.getByTestId('kn-story-detail-tab-tasks').click();
    await expect(storyTaskNames(page)).toHaveText(names);
    await expect(page.getByTestId('kn-story-tasks-generate-select')).toHaveValue(
      `${template.name} (3)`,
    );
  });
});

test.describe('generating tasks from a template', () => {
  test('the story menu opens the Tasks tab with the story template selected', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const names = [uniq('design'), uniq('build'), uniq('review')];
    await owner.api.createStoryTemplate(project.id, [uniq('other')]);
    const template = await owner.api.createStoryTemplate(project.id, names);
    const story = await owner.api.createStory(project.id, { templateId: template.id });
    const created = await owner.api.listStoryTasks(project.id, story.id);
    expect(created.map((task) => task.name)).toEqual(names);
    await owner.api.delete(`/api/v1/projects/${project.id}/tasks/${created[1]!.id}`);
    await openAs(page, owner.api, `${backlogUrl(project)}?story=${story.id}`);

    await page.getByTestId('kn-story-detail-actions-menu').click();
    await page.getByTestId('kn-story-detail-generate-tasks-button').click();
    await expect(page.getByTestId('kn-story-detail-tab-panel-tasks')).toBeVisible();
    const select = page.getByTestId('kn-story-tasks-generate-select');
    await expect(select).toBeFocused();
    await expect(select).toHaveValue(`${template.name} (3)`);
    await page.getByTestId('kn-story-tasks-generate-button').click();
    await expect(notification(page, '1 task created, 2 skipped.')).toBeVisible();
    await expect(storyTaskNames(page)).toHaveText([names[0]!, names[2]!, names[1]!]);
    await expect(page.getByTestId('kn-story-detail-tab-tasks')).toContainText('3');
  });

  test('the Tasks tab waits for a template, then a second run skips every task', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const names = [uniq('design'), uniq('build'), uniq('review')];
    await owner.api.createStoryTemplate(project.id, [uniq('other')]);
    const template = await owner.api.createStoryTemplate(project.id, names);
    const story = await owner.api.readyStory(project.id);
    await openAs(page, owner.api, `${backlogUrl(project)}?story=${story.id}`);

    await page.getByTestId('kn-story-detail-tab-tasks').click();
    await expect(page.getByTestId('kn-story-tasks-empty')).toBeVisible();
    await expect(page.getByTestId('kn-story-tasks-generate-select')).toHaveValue('');
    const generate = page.getByTestId('kn-story-tasks-generate-button');
    await expect(generate).toBeDisabled();
    await pickOption(page, 'kn-story-tasks-generate-select', `${template.name} (3)`);
    await generate.click();
    await expect(notification(page, '3 tasks created, 0 skipped.')).toBeVisible();
    await expect(storyTaskNames(page)).toHaveText(names);

    await generate.click();
    await expect(notification(page, '0 tasks created, 3 skipped.')).toBeVisible();
    await expect(storyTaskNames(page)).toHaveText(names);
    expect(await owner.api.listStoryTasks(project.id, story.id)).toHaveLength(3);
  });

  test('in a Kanban project the tasks attach to the story without a sprint', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ type: 'KANBAN' });
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    const names = [uniq('design'), uniq('build')];
    const template = await owner.api.createStoryTemplate(project.id, names);
    await openAs(page, owner.api, `/projects/${project.id}/kanban?story=${story.id}&tab=tasks`);

    await pickOption(page, 'kn-story-tasks-generate-select', `${template.name} (2)`);
    await page.getByTestId('kn-story-tasks-generate-button').click();
    await expect(notification(page, '2 tasks created, 0 skipped.')).toBeVisible();
    await expect(storyTaskNames(page)).toHaveText(names);
    const tasks = await owner.api.listStoryTasks(project.id, story.id);
    expect(
      tasks.map(({ name, storyId, sprintId, type }) => ({ name, storyId, sprintId, type })),
    ).toEqual(names.map((name) => ({ name, storyId: story.id, sprintId: null, type: 'STORY' })));
  });
});

test.describe('story template rights', () => {
  test('a team member reads the templates without editing them, and applies them', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const names = [uniq('design'), uniq('build')];
    const template = await owner.api.createStoryTemplate(project.id, names);
    const story = await owner.api.readyStory(project.id);
    await openAs(page, member.api, settingsUrl(project));

    const row = page.getByTestId(`kn-story-template-${template.id}`);
    await expect(row.getByTestId(`kn-story-template-${template.id}-name`)).toHaveText(
      template.name,
    );
    await expect(page.getByTestId('kn-story-templates-new')).toHaveCount(0);
    await expect(row.getByTestId(`kn-story-template-${template.id}-edit`)).toHaveCount(0);
    await expect(row.getByTestId(`kn-story-template-${template.id}-delete`)).toHaveCount(0);
    const toggle = row.getByTestId(`kn-story-template-${template.id}-toggle`);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(
      row.getByTestId(`kn-story-template-${template.id}-details`).getByRole('listitem'),
    ).toHaveText(names);

    const path = `/api/v1/projects/${project.id}/story-templates`;
    const update = await member.api.send('PUT', `${path}/${template.id}`, { name: uniq('tpl') });
    expect(update.status()).toBe(403);
    expect((await member.api.send('DELETE', `${path}/${template.id}`)).status()).toBe(403);
    expect((await member.api.send('POST', path, { name: uniq('tpl') })).status()).toBe(403);

    await page.goto(app(`${backlogUrl(project)}?story=${story.id}&tab=tasks`));
    await pickOption(page, 'kn-story-tasks-generate-select', `${template.name} (2)`);
    await page.getByTestId('kn-story-tasks-generate-button').click();
    await expect(notification(page, '2 tasks created, 0 skipped.')).toBeVisible();
    await expect(storyTaskNames(page)).toHaveText(names);
    expect((await owner.api.listStoryTemplates(project.id))[0]?.name).toBe(template.name);
  });
});
