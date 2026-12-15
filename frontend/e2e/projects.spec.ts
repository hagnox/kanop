// SPDX-License-Identifier: AGPL-3.0-only
import {
  app,
  dialog,
  expect,
  instanceKey,
  openAs,
  pickOption,
  projectKey,
  test,
  uniq,
} from './fixtures';

test.describe('projects', () => {
  test('creates a private project by default and opens it', async ({ page, newUser }) => {
    const { api } = await newUser();
    const pkey = projectKey();
    const name = uniq('proj');
    await openAs(page, api, '/projects');

    await expect(page.getByTestId('kn-projects-empty')).toBeVisible();
    await page.getByTestId('kn-projects-create-button').click();
    await expect(page.getByTestId('kn-project-create-private-switch')).toBeChecked();
    await expect(page.getByTestId('kn-project-create-type-select')).toHaveValue('Scrum');
    await page.getByTestId('kn-project-create-pkey-input').fill(pkey.toLowerCase());
    await expect(page.getByTestId('kn-project-create-pkey-input')).toHaveValue(pkey);
    await page.getByTestId('kn-project-create-name-input').fill(name);
    await page.getByTestId('kn-project-create-submit-button').click();

    await expect(page).toHaveURL(/\/projects\/[A-Z0-9]+/);
    await expect(page.getByTestId('kn-project-pkey')).toHaveText(pkey);
    await expect(page.getByTestId('kn-project-name')).toHaveText(name);

    await page.goto('projects');
    const card = page.getByTestId(`kn-projects-card-${pkey}`);
    await expect(card).toBeVisible();
    await expect(card.getByTestId('kn-projects-card-private-badge')).toBeVisible();
    await expect(card.getByTestId('kn-projects-card-role-badge').first()).toBeVisible();
  });

  test('a new user creates the sample project from the empty page and lands in it', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    await openAs(page, api, '/projects');

    await expect(page.getByTestId('kn-projects-empty')).toBeVisible();
    await page.getByTestId('kn-projects-empty-sample-button').click();

    // The whole sample is built in one request: a few seconds on a loaded test server.
    await expect(page).toHaveURL(/\/projects\/PET[A-Z0-9]+/, { timeout: 30_000 });
    await expect(page.getByTestId('kn-project-name')).toHaveText(`Peetic ${user.username}`);
  });

  test('the creation dialog offers the sample project, in French for a French user', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    await page.addInitScript((key) => localStorage.setItem(key, 'fr'), instanceKey('kn-lang'));
    await api.put('/api/v1/me/preferences', { emailNotifications: true, language: 'fr' });
    await openAs(page, api, '/projects');

    await page.getByTestId('kn-projects-create-button').click();
    const sample = dialog(page).getByTestId('kn-project-create-sample-button');
    await expect(sample).toHaveText("Créer un projet d'exemple");
    await sample.click();

    await expect(page).toHaveURL(/\/projects\/PET[A-Z0-9]+/, { timeout: 30_000 });
    await expect(page.getByTestId('kn-project-name')).toHaveText(`Peetic ${user.username}`);
    const project = await api.get<{ id: number }>(
      `/api/v1/projects/${await page.getByTestId('kn-project-pkey').textContent()}`,
    );
    const features = await api.get<{ name: string }[]>(`/api/v1/projects/${project.id}/features`);
    expect(features.map((feature) => feature.name)).toContain("Profil de l'animal");
  });

  test('a Kanban project has a Kanban board and no planning nor task board', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects');

    await page.getByTestId('kn-projects-create-button').click();
    await page.getByTestId('kn-project-create-pkey-input').fill(projectKey());
    await page.getByTestId('kn-project-create-name-input').fill(uniq('proj'));
    await pickOption(page, 'kn-project-create-type-select', 'Kanban');
    await expect(page.getByTestId('kn-project-create-type-description')).toContainText(
      'Continuous flow',
    );
    await page.getByTestId('kn-project-create-submit-button').click();

    await expect(page).toHaveURL(/\/projects\/[A-Z0-9]+/);
    const base = /\/projects\/[A-Z0-9]+/.exec(page.url())![0];
    await expect(page.getByTestId('kn-project-kanban-tab')).toBeVisible();
    await expect(page.getByTestId('kn-project-planning-tab')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-board-tab')).toHaveCount(0);
    for (const window of ['planning', 'board']) {
      await page.goto(app(`${base}/${window}`));
      await expect(page).toHaveURL(new RegExp(`${base}/backlog$`));
    }
  });

  test('rejects an invalid and a duplicate key', async ({ page, newUser }) => {
    const { api } = await newUser();
    const existing = await api.createProject();
    await openAs(page, api, '/projects');

    await page.getByTestId('kn-projects-create-button').click();
    await page.getByTestId('kn-project-create-pkey-input').fill('1234');
    await page.getByTestId('kn-project-create-name-input').fill(uniq('proj'));
    await page.getByTestId('kn-project-create-submit-button').click();
    await expect(page.getByTestId('kn-project-create-pkey-error')).toContainText(
      'Use uppercase letters and digits, with at least one letter',
    );

    await page.getByTestId('kn-project-create-pkey-input').fill(existing.pkey);
    await page.getByTestId('kn-project-create-submit-button').click();
    await expect(page.getByTestId('kn-project-create-pkey-error')).toContainText(
      'This project key is already used.',
    );
    await expect(page.getByTestId('kn-project-create-form')).toBeVisible();

    await page.getByTestId('kn-project-create-cancel-button').click();
    await expect(page.getByTestId('kn-project-create-form')).toBeHidden();
  });

  test('lists mine and public projects separately', async ({ page, newUser }) => {
    const owner = await newUser();
    const viewer = await newUser();
    const mine = await viewer.api.createProject({ privateProject: true });
    const pub = await owner.api.createProject({ privateProject: false });
    const hidden = await owner.api.createProject({ privateProject: true });

    await openAs(page, viewer.api, '/projects');
    await expect(page.getByTestId(`kn-projects-card-${mine.pkey}`)).toBeVisible();
    await expect(page.getByTestId(`kn-projects-card-${pub.pkey}`)).toHaveCount(0);

    await page.getByTestId('kn-projects-public-tab').click();
    await expect(page.getByTestId(`kn-projects-card-${pub.pkey}`)).toBeVisible();
    await expect(page.getByTestId(`kn-projects-card-${mine.pkey}`)).toHaveCount(0);
    await expect(page.getByTestId(`kn-projects-card-${hidden.pkey}`)).toHaveCount(0);
  });

  test('settings can be edited by the owner', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject({ privateProject: true });
    const renamed = uniq('renamed');
    await openAs(page, api, `/projects/${project.id}/settings`);

    await page.getByTestId('kn-project-settings-name-input').fill(renamed);
    await page.getByTestId('kn-project-settings-description-input').fill('Edited by e2e');
    await page.getByTestId('kn-project-settings-private-switch').uncheck();
    await page.getByTestId('kn-project-settings-save-button').click();
    await expect(page.getByText('Project saved.').first()).toBeVisible();
    await expect(page.getByTestId('kn-project-name')).toHaveText(renamed);

    await page.reload();
    await expect(page.getByTestId('kn-project-settings-name-input')).toHaveValue(renamed);
    await expect(page.getByTestId('kn-project-settings-private-switch')).not.toBeChecked();
    await expect(page.getByTestId('kn-project-settings-description-input')).toHaveValue(
      'Edited by e2e',
    );
  });

  test('a Scrum Master who is not the owner edits the settings but not the visibility', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const scrumMaster = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, scrumMaster.user.id, ['SCRUM_MASTER']);
    const renamed = uniq('renamed');
    await openAs(page, scrumMaster.api, `/projects/${project.id}`);
    await page.getByTestId('kn-project-settings-tab').click();

    await expect(page.getByTestId('kn-project-settings-private-switch')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-settings-visibility')).toHaveValue('Private');
    await expect(page.getByTestId('kn-project-settings-visibility-hint')).toHaveText(
      'Only the team owner or an administrator can change the visibility.',
    );
    await page.getByTestId('kn-project-settings-name-input').fill(renamed);
    await page.getByTestId('kn-project-settings-save-button').click();
    await expect(page.getByText('Project saved.').first()).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('kn-project-settings-name-input')).toHaveValue(renamed);
    await expect(page.getByTestId('kn-project-settings-visibility')).toHaveValue('Private');
  });

  test('archiving makes the project read only until an admin unarchives it', async ({
    page,
    newUser,
    adminApi,
    browser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/settings`);

    await page.getByTestId('kn-project-settings-archive-button').click();
    await dialog(page).getByRole('button', { name: 'Archive project' }).click();
    await expect(page.getByTestId('kn-project-archived-badge')).toBeVisible();
    await expect(page.getByTestId('kn-project-settings-readonly')).toBeVisible();
    await expect(page.getByTestId('kn-project-settings-save-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-settings-unarchive-button')).toHaveCount(0);

    await page.getByTestId('kn-project-backlog-tab').click();
    await expect(page.getByTestId('kn-project-backlog-archived-notice')).toBeVisible();
    await expect(page.getByTestId('kn-project-backlog-create-story-button')).toHaveCount(0);

    const adminPage = await browser.newPage();
    await openAs(adminPage, adminApi, `/projects/${project.id}/settings`);
    await expect(adminPage.getByTestId('kn-project-archived-badge')).toBeVisible();
    await adminPage.getByTestId('kn-project-settings-unarchive-button').click();
    await expect(adminPage.getByTestId('kn-project-archived-badge')).toHaveCount(0);
    await adminPage.close();

    await page.goto(`projects/${project.id}/settings`);
    await expect(page.getByTestId('kn-project-archived-badge')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-settings-save-button')).toBeVisible();
  });

  test('deleting asks for a confirmation naming the project', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/settings`);

    await page.getByTestId('kn-project-settings-delete-button').click();
    await expect(dialog(page)).toContainText(`Delete project ${project.pkey}?`);
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByTestId('kn-project-name')).toHaveText(project.name);

    await page.getByTestId('kn-project-settings-delete-button').click();
    await dialog(page).getByRole('button', { name: 'Delete project' }).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByTestId(`kn-projects-card-${project.pkey}`)).toHaveCount(0);

    await page.goto(`projects/${project.id}/backlog`);
    await expect(page.getByTestId('kn-project-not-found')).toBeVisible();
  });

  test('an unknown project shows the not found state with a way back', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects/987654321/backlog');
    await expect(page.getByTestId('kn-project-not-found')).toContainText('Project not found');
    await expect(page.getByTestId('kn-project-not-found-message')).toBeVisible();
    await page.getByTestId('kn-project-back-link').click();
    await expect(page).toHaveURL(/\/projects$/);
  });

  test('the project switcher opens the same page in another project, else its home', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const first = await api.createProject();
    const second = await api.createProject({ privateProject: false });
    const kanban = await api.createProject({ type: 'KANBAN' });
    await openAs(page, api, `/projects/${first.id}/board`);

    const switcher = page.getByTestId('kn-project-switcher-button');
    // Choosing a project recreates the switcher while the previous panel still fades out: wait for
    // that panel to go, then work inside the single open listbox.
    const listbox = page.getByRole('listbox');
    const open = async () => {
      await expect(listbox).toHaveCount(0);
      await switcher.click();
      await expect(listbox).toHaveCount(1);
    };
    const option = (id: number) => listbox.getByTestId(`kn-project-switcher-option-${id}`);
    await expect(switcher).toHaveAttribute('aria-expanded', 'false');
    await open();
    await expect(switcher).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('kn-project-switcher-header')).toHaveText(/Task board/);
    await expect(page.getByTestId(`kn-project-switcher-current-${first.id}`)).toBeVisible();
    await expect(page.getByTestId(`kn-project-switcher-private-${first.id}`)).toBeVisible();
    await expect(page.getByTestId(`kn-project-switcher-private-${second.id}`)).toHaveCount(0);
    await option(second.id).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${second.pkey}/board(?:\\?sprint=S\\d+)?$`));
    await expect(page.getByTestId('kn-project-name')).toHaveText(second.name);
    await expect(page.getByTestId('kn-project-board-tab')).toHaveAttribute('aria-current', 'page');

    await open();
    await option(kanban.id).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${kanban.pkey}/backlog$`));
    await expect(page.getByTestId('kn-project-name')).toHaveText(kanban.name);

    await page.getByTestId('kn-project-kanban-tab').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${kanban.pkey}/kanban$`));
    await open();
    await option(second.id).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${second.pkey}/backlog$`));
  });

  test('the project switcher works with the keyboard', async ({ page, newUser }) => {
    const { api } = await newUser();
    const first = await api.createProject();
    const second = await api.createProject();
    await openAs(page, api, `/projects/${first.id}/features`);

    const switcher = page.getByTestId('kn-project-switcher-button');
    await switcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`kn-project-switcher-option-${first.id}`)).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveAccessibleName(/Features/);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('kn-project-switcher-panel')).toHaveCount(0);
    await expect(switcher).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`kn-project-switcher-option-${first.id}`)).toBeFocused();
    const order = await page
      .locator('[data-testid^="kn-project-switcher-option-"]')
      .evaluateAll((options) => options.map((option) => option.getAttribute('data-testid')));
    const down =
      order.indexOf(`kn-project-switcher-option-${first.id}`) <
      order.indexOf(`kn-project-switcher-option-${second.id}`);
    await page.keyboard.press(down ? 'ArrowDown' : 'ArrowUp');
    await expect(page.getByTestId(`kn-project-switcher-option-${second.id}`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/projects/${second.pkey}/features$`));
    await expect(page.getByTestId('kn-project-name')).toHaveText(second.name);
    await expect(switcher).toBeFocused();
  });

  test('switching to a project where the user has no role keeps the page, read only', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const own = await member.api.createProject();
    const other = await owner.api.createProject();
    await owner.api.setRoles(other.id, member.user.id, ['TEAM_MEMBER']);
    await openAs(page, member.api, `/projects/${own.id}/settings`);
    await expect(page.getByTestId('kn-project-settings-save-button')).toBeVisible();

    await page.getByTestId('kn-project-switcher-button').click();
    await page.getByTestId(`kn-project-switcher-option-${other.id}`).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${other.pkey}/settings/general$`));
    await expect(page.getByTestId('kn-project-settings-readonly')).toBeVisible();
    await expect(page.getByTestId('kn-project-settings-save-button')).toHaveCount(0);
  });

  test('the project switcher and the logo lead back to the project list', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, `/projects/${project.id}/backlog`);

    await expect(page).toHaveTitle(`Backlog · ${project.pkey} · Kanop`);
    await expect(page.getByTestId('kn-project-name')).toHaveText(project.name);
    await page.getByTestId('kn-project-switcher-button').click();
    await page.getByTestId('kn-project-switcher-all').click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page).toHaveTitle('Projects · Kanop');

    await page.goto(`projects/${project.id}/board`);
    await expect(page).toHaveTitle(`Task board · ${project.pkey} · Kanop`);
    await page.getByTestId('kn-shell-logo').click();
    await expect(page).toHaveURL(/\/projects$/);
  });

  test('an unknown page shows the not found page with a way back', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/no/such/page');

    await expect(page).toHaveURL(/\/no\/such\/page$/);
    await expect(page.getByTestId('kn-not-found')).toContainText('Page not found');
    await expect(page).toHaveTitle('Page not found · Kanop');
    await page.getByTestId('kn-not-found-back-link').click();
    await expect(page).toHaveURL(/\/projects$/);
  });

  test('the former account urls open the profile and the settings', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/account');
    await expect(page).toHaveURL(/\/profile$/);
    await page.goto('account/tokens');
    await expect(page).toHaveURL(/\/settings\/tokens$/);
  });
});
