// SPDX-License-Identifier: AGPL-3.0-only
import { Page, dialog, expect, openAs, pickOption, test, uniq } from './fixtures';

const list = (page: Page) =>
  page.getByTestId('kn-story-list-SANDBOX').getByTestId('kn-story-row-name');
const menu = (page: Page) => page.getByTestId('kn-saved-filters-menu');

async function openMenu(page: Page) {
  await page.getByTestId('kn-saved-filters-button').click();
  await expect(menu(page)).toBeVisible();
}

async function saveCurrent(page: Page, name: string, share?: boolean) {
  await openMenu(page);
  await page.getByTestId('kn-saved-filters-save').click();
  await dialog(page).getByTestId('kn-saved-filter-name-input').fill(name);
  const shareBox = dialog(page).getByTestId('kn-saved-filter-shared-checkbox');
  if (share === undefined) {
    await expect(shareBox).toHaveCount(0);
  } else if (share) {
    await shareBox.check();
  }
  await dialog(page).getByTestId('kn-saved-filter-submit-button').click();
  await expect(dialog(page)).toHaveCount(0);
}

test.describe('saved backlog filters', () => {
  test('a private filter stays with its author; one shared by the Product Owner applies the same criteria for every member', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const login = await owner.api.createStory(project.id, { name: uniq('login') });
    const crash = await owner.api.createStory(project.id, { name: uniq('crash'), type: 'DEFECT' });
    const defects = uniq('Defects');

    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await expect(list(page)).toHaveText([login.name, crash.name]);
    await pickOption(page, 'kn-project-backlog-type-filter', 'Defect');
    await saveCurrent(page, defects, true);
    await expect(page.getByTestId('kn-saved-filters-button')).toHaveText(defects);

    const memberContext = await browser.newContext();
    const memberPage = await memberContext.newPage();
    await openAs(memberPage, member.api, `/projects/${project.id}/backlog`);
    await expect(list(memberPage)).toHaveText([login.name, crash.name]);
    await openMenu(memberPage);
    const shared = memberPage.getByTestId('kn-saved-filters-group-shared');
    await shared.getByRole('menuitemradio', { name: defects }).click();
    await expect(menu(memberPage)).toHaveCount(0);
    await expect(list(memberPage)).toHaveText([crash.name]);
    await expect(memberPage.getByTestId('kn-project-backlog-type-filter')).toHaveValue('Defect');
    await expect(memberPage.getByTestId('kn-saved-filters-rename')).toHaveCount(0);

    await memberPage.getByTestId('kn-project-backlog-clear-filters-button').click();
    await memberPage.getByTestId('kn-project-backlog-search-input').fill(login.name);
    const mine = uniq('Mine');
    await saveCurrent(memberPage, mine);
    await openMenu(memberPage);
    await expect(memberPage.getByTestId('kn-saved-filters-group-own')).toContainText(mine);
    await memberContext.close();

    await page.reload();
    await openMenu(page);
    await expect(menu(page)).toContainText(defects);
    await expect(menu(page)).not.toContainText(mine);
  });

  test('the author renames and deletes their filter; a name already used is refused and no story changes', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const login = await owner.api.createStory(project.id, { name: uniq('login') });
    const crash = await owner.api.createStory(project.id, { name: uniq('crash'), type: 'DEFECT' });

    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-project-backlog-search-input').fill(login.name);
    await saveCurrent(page, 'Logins', false);
    await page.getByTestId('kn-project-backlog-clear-filters-button').click();
    await pickOption(page, 'kn-project-backlog-type-filter', 'Defect');
    await saveCurrent(page, 'Defects', false);

    await page.getByTestId('kn-saved-filters-rename').click();
    await dialog(page).getByTestId('kn-saved-filter-name-input').fill('logins');
    await dialog(page).getByTestId('kn-saved-filter-submit-button').click();
    await expect(dialog(page).getByTestId('kn-saved-filter-name-error')).toHaveText(
      'A filter with this name already exists.',
    );
    await dialog(page).getByTestId('kn-saved-filter-name-input').fill('Crashes');
    await dialog(page).getByTestId('kn-saved-filter-submit-button').click();
    await expect(page.getByTestId('kn-saved-filters-button')).toHaveText('Crashes');

    await page.getByTestId('kn-saved-filters-delete').click();
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('kn-saved-filters-button')).toHaveText('Saved filters');
    await expect(list(page)).toHaveText([crash.name]);
    await openMenu(page);
    await expect(menu(page)).toContainText('Logins');
    await expect(menu(page)).not.toContainText('Crashes');
    await page.keyboard.press('Escape');
    await page.getByTestId('kn-project-backlog-clear-filters-button').click();
    await expect(list(page)).toHaveText([login.name, crash.name]);
  });
});
