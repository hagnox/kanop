// SPDX-License-Identifier: AGPL-3.0-only
import {
  Locator,
  Page,
  TestTask,
  addDays,
  app,
  expect,
  notification,
  openAs,
  test,
  today,
} from './fixtures';

const pick = async (page: Page, task: TestTask, option: string) => {
  const menu = page.getByTestId(`kn-task-card-${task.uid}-menu`);
  await menu.focus();
  await page.keyboard.press('Enter');
  const item = page.getByTestId(`kn-task-card-${task.uid}-${option}`);
  await expect(item).toBeVisible();
  await item.focus();
  await page.keyboard.press('Enter');
};

const switchOf = (page: Page, name: string): Locator =>
  page.getByTestId(`kn-project-preferences-${name}-switch`);

test.describe('project preferences', () => {
  test('the Scrum Master limits urgent tasks and hides the recurrent row of the board', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    const release = await api.createRelease(project.id);
    const sprint = await api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await api.readyStory(project.id, { effort: 3 });
    await api.planStory(project.id, story.id, sprint.id);
    await api.activateSprint(project.id, sprint.id);
    const first = await api.createSprintTask(project.id, sprint.id, 'URGENT');
    const second = await api.createSprintTask(project.id, sprint.id, 'URGENT');
    await api.setTaskState(project.id, first.id, 'IN_PROGRESS');

    await openAs(page, api, `/projects/${project.id}/settings/preferences`);
    const sidebar = page.getByTestId('kn-project-sidebar');
    await expect(sidebar.getByTestId('kn-project-settings-preferences-tab')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(switchOf(page, 'autoDoneStory')).toBeChecked();
    await page.getByTestId('kn-project-preferences-urgent-limit-input').fill('1');
    await switchOf(page, 'displayRecurrentTasks').click();
    await page.getByTestId('kn-project-preferences-save-button').click();
    await expect(notification(page, 'Preferences saved.')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('kn-project-preferences-urgent-limit-input')).toHaveValue('1');
    await expect(switchOf(page, 'displayRecurrentTasks')).not.toBeChecked();

    await page.goto(app(`/projects/${project.pkey}/board`));
    await expect(page.getByTestId('kn-board-row-URGENT')).toBeVisible();
    await expect(page.getByTestId('kn-board-row-RECURRENT')).toHaveCount(0);
    await pick(page, second, 'move-IN_PROGRESS');
    await expect(
      notification(page, 'The limit of urgent tasks in progress has been reached'),
    ).toBeVisible();
    await expect(
      page.getByTestId('kn-board-cell-URGENT-TODO').getByTestId(`kn-task-card-${second.uid}`),
    ).toBeVisible();
  });

  test('a team member reads the preferences without changing them', async ({ page, newUser }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);

    await openAs(page, member.api, `/projects/${project.id}/settings/preferences`);
    await expect(page.getByTestId('kn-project-preferences-readonly')).toBeVisible();
    await expect(switchOf(page, 'assignOnBeginTask')).toBeDisabled();
    await expect(page.getByTestId('kn-project-preferences-save-button')).toHaveCount(0);
  });
});
