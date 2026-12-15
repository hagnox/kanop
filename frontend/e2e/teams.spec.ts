// SPDX-License-Identifier: AGPL-3.0-only
import {
  dialog,
  expect,
  notification,
  openAs,
  pickOption,
  pickOptionByKeyboard,
  projectKey,
  test,
  uniq,
  app,
} from './fixtures';

test.describe('teams', () => {
  test('a user creates a team from the settings, renames it, manages its members and deletes it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const candidate = await newUser();
    await openAs(page, owner.api, '/projects');
    await page.getByTestId('kn-shell-user-menu-button').click();
    await page.getByTestId('kn-shell-settings-button').click();
    await page.getByTestId('kn-settings-nav-teams').click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByTestId('kn-teams-empty')).toBeVisible();

    const name = uniq('Team');
    await page.getByTestId('kn-team-form-name-input').fill(name);
    await page.getByTestId('kn-team-form-submit-button').click();
    await expect(page).toHaveURL(/\/teams\/\d+$/);
    await expect(page.getByTestId('kn-team-editor-name')).toHaveText(name);
    await expect(page.getByTestId('kn-team-editor-owner')).toContainText(owner.user.username);
    await expect(page.getByTestId('kn-team-editor-velocity')).toContainText('No closed sprint yet');
    await expect(page.getByTestId('kn-team-editor-no-project')).toBeVisible();
    await expect(
      page.locator('[data-testid^="kn-teams-item-"][aria-current="page"]'),
    ).toContainText(name);

    const renamed = `${name} renamed`;
    await page.getByTestId('kn-team-form-name-input').fill(renamed);
    await page.getByTestId('kn-team-form-description-input').fill('Builds the product');
    await page.getByTestId('kn-team-form-submit-button').click();
    await expect(notification(page, `Team ${renamed} saved.`)).toBeVisible();
    await expect(page.getByTestId('kn-teams-item-name').filter({ hasText: renamed })).toBeVisible();

    await page.getByTestId('kn-team-members-user-input').locator('xpath=..').click();
    await page.getByTestId('kn-team-members-user-input').fill(candidate.user.username);
    await page.getByRole('option').filter({ hasText: candidate.user.username }).first().click();
    await page.getByTestId('kn-team-members-add-button').click();
    const row = page.getByTestId(`kn-team-members-row-${candidate.user.username}`);
    await expect(row).toBeVisible();
    await expect(page.getByTestId('kn-team-members-count')).toContainText('Members (2)');
    const checkbox = page.getByTestId(`kn-team-members-sm-checkbox-${candidate.user.username}`);
    await expect(checkbox).not.toBeChecked();

    await checkbox.click();
    await expect(notification(page, /is now Scrum Master in/)).toBeVisible();
    await expect(checkbox).toBeChecked();
    await page.reload();
    await expect(checkbox).toBeChecked();

    await page.getByTestId(`kn-team-members-remove-button-${candidate.user.username}`).click();
    await expect(dialog(page)).toContainText(`Remove ${candidate.user.firstName}`);
    await expect(dialog(page)).toContainText('every project of the team');
    await dialog(page).getByRole('button', { name: 'Remove' }).click();
    await expect(row).toHaveCount(0);

    await page.getByTestId('kn-team-editor-delete-button').click();
    await expect(dialog(page)).toContainText(`Delete team ${renamed}?`);
    await dialog(page).getByRole('button', { name: 'Delete team' }).click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByTestId('kn-teams-empty')).toBeVisible();
  });

  test('a team with projects cannot be deleted and a duplicate name is refused', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const team = await owner.api.createTeam();
    const project = await owner.api.createProject({ teamId: team.id });
    await openAs(page, owner.api, `/teams/${team.id}`);

    await expect(page.getByTestId(`kn-team-editor-project-${project.pkey}`)).toBeVisible();
    await expect(page.getByTestId('kn-team-editor-delete-button')).toBeDisabled();
    await expect(page.getByTestId('kn-team-editor-delete-hint')).toContainText('cannot be deleted');

    await page.getByTestId('kn-teams-create-button').click();
    await expect(page).toHaveURL(/\/teams$/);
    await page.getByTestId('kn-team-form-name-input').fill(team.name.toUpperCase());
    await page.getByTestId('kn-team-form-submit-button').click();
    await expect(page.getByTestId('kn-team-form-name-error')).toContainText(
      'A team with this name already exists.',
    );
  });

  test('a project is created with an existing team and moved to another one', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const first = await owner.api.createTeam();
    const second = await owner.api.createTeam();
    await openAs(page, owner.api, '/projects');

    const pkey = projectKey();
    await page.getByTestId('kn-projects-create-button').click();
    await expect(page.getByTestId('kn-project-create-team-select')).toHaveValue(
      'New team named after the project',
    );
    await pickOption(page, 'kn-project-create-team-select', first.name);
    await expect(page.getByTestId('kn-project-create-team-description')).toContainText(first.name);
    await page.getByTestId('kn-project-create-pkey-input').fill(pkey);
    await page.getByTestId('kn-project-create-name-input').fill(uniq('proj'));
    await page.getByTestId('kn-project-create-submit-button').click();
    await expect(page.getByTestId('kn-project-pkey')).toHaveText(pkey);
    const projectId = /\/projects\/([A-Z0-9]+)/.exec(page.url())?.[1];
    await page.goto(app(`/projects/${projectId}/settings/team`));
    await expect(page.getByTestId('kn-project-team-name')).toHaveText(first.name);
    await pickOptionByKeyboard(page, 'kn-project-team-select', second.name);
    await page.getByTestId('kn-project-team-change-button').click();
    await expect(dialog(page)).toContainText(`Move ${pkey} to ${second.name}?`);
    await dialog(page).getByRole('button', { name: 'Change team' }).click();
    await expect(page.getByTestId('kn-project-team-name')).toHaveText(second.name);
    await expect(notification(page, `${pkey} now uses the team ${second.name}.`)).toBeVisible();
  });

  test('the members page shows team roles and project roles apart', async ({ page, newUser }) => {
    const owner = await newUser();
    const developer = await newUser();
    const productOwner = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, developer.user.id, ['TEAM_MEMBER']);
    await owner.api.setRoles(project.id, productOwner.user.id, ['PRODUCT_OWNER']);
    await openAs(page, owner.api, `/projects/${project.id}/members`);

    await expect(page.getByTestId('kn-project-members-team-notice')).toContainText(
      'every project of the team',
    );
    const ownerRow = page.getByTestId(`kn-project-members-row-${owner.user.username}`);
    await expect(ownerRow).toContainText('Team owner');
    await expect(ownerRow.getByTestId('kn-project-members-team-role')).toHaveText('Scrum Master');
    await expect(ownerRow.getByTestId('kn-project-members-project-roles')).toHaveText(
      'Product Owner',
    );
    const devRow = page.getByTestId(`kn-project-members-row-${developer.user.username}`);
    await expect(devRow.getByTestId('kn-project-members-team-role')).toHaveText('Team member');
    await expect(devRow.getByTestId('kn-project-members-project-roles')).toHaveText('None');
    const poRow = page.getByTestId(`kn-project-members-row-${productOwner.user.username}`);
    await expect(poRow.getByTestId('kn-project-members-team-role')).toHaveText('None');

    await devRow
      .getByTestId(`kn-project-members-role-select-${developer.user.username}`)
      .locator('xpath=..')
      .click();
    await page.getByRole('option', { name: 'Scrum Master', exact: true }).click();
    await expect(notification(page, /Scrum Master is a team role/)).toBeVisible();
    await expect(devRow.getByTestId('kn-project-members-team-role')).toHaveText('Scrum Master');

    await page.getByTestId('kn-project-members-team-link').click();
    await expect(page).toHaveURL(/\/teams\/\d+$/);
    await expect(
      page.getByTestId(`kn-team-members-sm-checkbox-${developer.user.username}`),
    ).toBeChecked();
  });

  test('a Scrum Master leaves the team; a plain member cannot open it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const scrumMaster = await newUser();
    const member = await newUser();
    const team = await owner.api.createTeam();
    await owner.api.createProject({ teamId: team.id });
    await owner.api.setTeamRole(team.id, scrumMaster.user.id, 'SCRUM_MASTER');
    await owner.api.setTeamRole(team.id, member.user.id, 'TEAM_MEMBER');

    await openAs(page, member.api, `/teams/${team.id}`);
    await expect(page.getByTestId('kn-team-editor-not-found')).toBeVisible();
    await expect(page.getByTestId(`kn-teams-item-${team.id}`)).toHaveCount(0);

    await page.context().clearCookies();
    await openAs(page, scrumMaster.api, `/teams/${team.id}`);
    await expect(page.getByTestId('kn-team-editor-danger-zone')).toHaveCount(0);
    await expect(page.getByTestId('kn-team-editor-owner-card')).toHaveCount(0);
    await page.getByTestId('kn-team-members-leave-button').click();
    await expect(dialog(page)).toContainText(`Leave ${team.name}?`);
    await dialog(page).getByRole('button', { name: 'Leave team' }).click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByTestId(`kn-teams-item-${team.id}`)).toHaveCount(0);
  });

  test('an administrator changes the owner of a team', async ({ page, newUser, adminApi }) => {
    const owner = await newUser();
    const next = await newUser();
    const team = await owner.api.createTeam();
    await owner.api.setTeamRole(team.id, next.user.id, 'TEAM_MEMBER');
    await openAs(page, adminApi, `/teams/${team.id}`);

    // The owner card sits below the fold at 1280 x 720.
    await pickOptionByKeyboard(page, 'kn-team-editor-owner-select', next.user.username);
    await page.getByTestId('kn-team-editor-owner-button').click();
    await expect(dialog(page)).toContainText('becomes the owner');
    await dialog(page).getByRole('button', { name: 'Change owner' }).click();
    await expect(page.getByTestId('kn-team-editor-owner')).toContainText(next.user.username);
    await expect(
      page.getByTestId(`kn-team-members-sm-checkbox-${next.user.username}`),
    ).toBeChecked();
  });
});
