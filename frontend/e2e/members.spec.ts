// SPDX-License-Identifier: AGPL-3.0-only
import { choosePreference, dialog, expect, notification, openAs, test } from './fixtures';

test.describe('project members', () => {
  test('a Scrum Master adds a member through the search combo box and changes the role', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const candidate = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await openAs(page, owner.api, `/projects/${project.id}/members`);

    await expect(page.getByTestId(`kn-project-members-row-${owner.user.username}`)).toContainText(
      'Team owner',
    );

    await page.getByTestId('kn-project-members-user-input').locator('xpath=..').click();
    await page.getByTestId('kn-project-members-user-input').fill(candidate.user.username);
    await page.getByRole('option').filter({ hasText: candidate.user.username }).first().click();
    await page.getByTestId('kn-project-members-add-button').click();

    const row = page.getByTestId(`kn-project-members-row-${candidate.user.username}`);
    await expect(row).toBeVisible();
    await expect(
      row.getByTestId('kn-project-members-role-select-' + candidate.user.username),
    ).toHaveValue('Team member');

    await row
      .getByTestId(`kn-project-members-role-select-${candidate.user.username}`)
      .locator('xpath=..')
      .click();
    await page.getByRole('option', { name: 'Stakeholder', exact: true }).click();
    await expect(
      row.getByTestId(`kn-project-members-role-select-${candidate.user.username}`),
    ).toHaveValue('Stakeholder');
    await expect(notification(page, /is now Stakeholder/)).toContainText(
      `${candidate.user.firstName} ${candidate.user.lastName}`,
    );

    await page.reload();
    await expect(
      page
        .getByTestId(`kn-project-members-row-${candidate.user.username}`)
        .getByTestId(`kn-project-members-role-select-${candidate.user.username}`),
    ).toHaveValue('Stakeholder');

    await page.getByTestId(`kn-project-members-remove-button-${candidate.user.username}`).click();
    await expect(dialog(page)).toContainText(
      `Remove ${candidate.user.firstName} ${candidate.user.lastName} from ${project.pkey}?`,
    );
    await dialog(page).getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByTestId(`kn-project-members-row-${candidate.user.username}`)).toHaveCount(
      0,
    );
  });

  test('the member search offers the people of my projects, and anyone else by exact username only', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const colleague = await newUser();
    const stranger = await newUser();
    const other = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(other.id, colleague.user.id, ['TEAM_MEMBER']);
    const project = await owner.api.createProject({ privateProject: true });
    await openAs(page, owner.api, `/projects/${project.id}/members`);

    await expect(page.getByTestId('kn-project-members-search-hint')).toContainText(
      'or the exact username of someone else',
    );
    const input = page.getByTestId('kn-project-members-user-input');
    const search = async (query: string) => {
      const answer = page.waitForResponse((response) =>
        response.url().includes(`/api/v1/users?query=${encodeURIComponent(query)}`),
      );
      await input.fill(query);
      await answer;
    };
    await input.locator('xpath=..').click();
    await search(colleague.user.username.slice(0, -1));
    await expect(page.getByRole('option').filter({ hasText: colleague.user.username })).toHaveCount(
      1,
    );

    await search(stranger.user.username.slice(0, -1));
    await expect(page.getByRole('option').filter({ hasText: stranger.user.username })).toHaveCount(
      0,
    );

    await search(stranger.user.username);
    await page.getByRole('option').filter({ hasText: stranger.user.username }).first().click();
    await page.getByTestId('kn-project-members-add-button').click();
    await expect(
      page.getByTestId(`kn-project-members-row-${stranger.user.username}`),
    ).toBeVisible();
  });

  test('the stakeholder role is not offered on a public project', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ privateProject: false });
    await openAs(page, owner.api, `/projects/${project.id}/members`);

    await page.getByTestId('kn-project-members-new-role-select').locator('xpath=..').click();
    await expect(page.getByRole('option', { name: 'Team member' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Stakeholder' })).toHaveCount(0);
  });

  test('a team member sees a read-only list and can leave the project', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    await openAs(page, member.api, `/projects/${project.id}/members`);

    await expect(page.getByTestId('kn-project-members-table')).toBeVisible();
    await expect(page.getByTestId('kn-project-members-add-form')).toHaveCount(0);
    await expect(
      page.getByTestId(`kn-project-members-role-select-${member.user.username}`),
    ).toHaveCount(0);
    await expect(
      page.getByTestId(`kn-project-members-remove-button-${owner.user.username}`),
    ).toHaveCount(0);
    await expect(page.getByTestId('kn-project-settings-tab')).toBeVisible();

    await expect(page.getByTestId('kn-project-members-leave-button')).toHaveText('Leave the team');
    await page.getByTestId('kn-project-members-leave-button').click();
    await expect(dialog(page)).toContainText(`Leave the team ${project.name}?`);
    await dialog(page).getByRole('button', { name: 'Leave the team' }).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByTestId(`kn-projects-card-${project.pkey}`)).toHaveCount(0);
  });

  test('an outsider gets the not found state on a private project', async ({ page, newUser }) => {
    const owner = await newUser();
    const outsider = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await openAs(page, outsider.api, `/projects/${project.id}/members`);
    await expect(page.getByTestId('kn-project-not-found')).toBeVisible();
  });

  test('selected role labels follow a live language switch', async ({ page, newUser }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    await openAs(page, owner.api, `/projects/${project.id}/members`);

    const rowSelect = page.getByTestId(`kn-project-members-role-select-${member.user.username}`);
    const newRole = page.getByTestId('kn-project-members-new-role-select');
    await expect(rowSelect).toHaveValue('Team member');
    await expect(newRole).toHaveValue('Team member');

    await choosePreference(page, 'language', 'fr');
    await page.getByTestId('kn-shell-back-to-project').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/members$`));
    await expect(page.getByTestId('kn-project-members-table')).toContainText('Membre');
    await expect(rowSelect).toHaveValue("Membre de l'équipe");
    await expect(newRole).toHaveValue("Membre de l'équipe");

    await choosePreference(page, 'language', 'en');
    await page.getByTestId('kn-shell-back-to-project').click();
    await expect(rowSelect).toHaveValue('Team member');
  });
});
