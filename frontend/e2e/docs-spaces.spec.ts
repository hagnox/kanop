// SPDX-License-Identifier: AGPL-3.0-only
import {
  Api,
  createUser,
  dialog,
  expect,
  openAs,
  projectKey,
  randomPassword,
  test,
  uniq,
} from './fixtures';
import { openSourceEditor } from './doc-modes';

interface Space {
  id: number;
  key: string;
  name: string;
}

interface SpacePage {
  id: number;
  reference: string;
  title: string;
}

function createSpace(admin: Api, name = uniq('Handbook')): Promise<Space> {
  return admin.post<Space>('/api/v1/doc-spaces', { key: projectKey(), name });
}

function setMember(api: Api, spaceId: number, userId: number, role: string) {
  return api.put(`/api/v1/doc-spaces/${spaceId}/members/${userId}`, { role });
}

function createSpacePage(api: Api, spaceId: number, title: string, body = '') {
  return api.post<SpacePage>(`/api/v1/doc-spaces/${spaceId}/pages`, { title, body });
}

test.describe('documentation spaces', () => {
  test('a writer creates a page in a space and edits it', async ({ page, newUser, adminApi }) => {
    const writer = await newUser();
    const space = await createSpace(adminApi);
    await setMember(adminApi, space.id, writer.user.id, 'WRITER');

    await openAs(page, writer.api, '/spaces');
    const card = page.getByTestId(`kn-spaces-card-${space.key}`);
    await expect(card).toContainText(space.name);
    await expect(card.getByTestId('kn-spaces-card-role-badge')).toHaveText('Writer');
    await card.click();

    await expect(page).toHaveURL(new RegExp(`/spaces/${space.key}$`));
    await expect(page.getByTestId('kn-docs-home-empty')).toBeVisible();
    await page.getByTestId('kn-docs-home-create-button').click();
    await dialog(page).getByTestId('kn-doc-title-input').fill('Onboarding');
    await dialog(page).getByTestId('kn-doc-title-submit-button').click();

    await expect(page).toHaveURL(new RegExp(`/spaces/${space.key}/\\d+$`));
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText('Onboarding');
    await openSourceEditor(page);
    await page.getByTestId('kn-doc-editor-source').fill('# Welcome\n\nRead this first.');
    await page.getByTestId('kn-doc-page-save-button').click();
    await expect(
      page.getByTestId('kn-doc-page-body').getByRole('heading', { name: 'Welcome' }),
    ).toBeVisible();

    const pages = await writer.api.get<SpacePage[]>(`/api/v1/doc-spaces/${space.id}/pages`);
    expect(pages.map((item) => item.title)).toEqual(['Onboarding']);
  });

  test('a manager adds a reader, who sees the space without any edit action', async ({
    page,
    browser,
    newUser,
    adminApi,
  }) => {
    const manager = await newUser();
    const reader = await newUser();
    const space = await createSpace(adminApi);
    await setMember(adminApi, space.id, manager.user.id, 'MANAGER');
    const guide = await createSpacePage(manager.api, space.id, uniq('Guide'), 'Some text.');

    await openAs(page, manager.api, `/spaces/${space.key}`);
    await page.getByTestId('kn-space-members-button').click();
    const members = dialog(page);
    await members.getByTestId('kn-space-members-user-input').locator('xpath=..').click();
    await members.getByTestId('kn-space-members-user-input').fill(reader.user.username);
    await page.getByRole('option').filter({ hasText: reader.user.username }).first().click();
    await members.getByTestId('kn-space-members-add-button').click();
    await expect(members.getByTestId(`kn-space-members-row-${reader.user.username}`)).toBeVisible();
    await members.getByTestId('kn-space-members-close-button').click();

    const context = await browser.newContext();
    const readerPage = await context.newPage();
    await openAs(readerPage, reader.api, `/spaces/${space.key}/${guide.id}`);
    await expect(readerPage.getByTestId('kn-doc-page-title')).toHaveText(guide.title);
    await expect(readerPage.getByTestId('kn-doc-page-body')).toContainText('Some text.');
    await expect(readerPage.getByTestId('kn-doc-page-write-button')).toHaveCount(0);
    await expect(readerPage.getByTestId('kn-docs-home-create-button')).toHaveCount(0);
    await expect(readerPage.getByTestId('kn-space-menu-button')).toHaveCount(0);
    await context.close();
  });

  test('a space reference in a project page opens the space page', async ({
    page,
    newUser,
    adminApi,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const space = await createSpace(adminApi);
    await setMember(adminApi, space.id, owner.user.id, 'READER');
    const handbook = await createSpacePage(adminApi, space.id, uniq('Handbook'), 'Rules.');
    const notes = await owner.api.post<SpacePage>(`/api/v1/projects/${project.id}/docs/pages`, {
      title: uniq('Notes'),
      body: `Follow ${handbook.reference}.`,
    });

    await openAs(page, owner.api, `/projects/${project.pkey}/docs/${notes.id}`);
    const link = page.getByTestId('kn-doc-page-body').getByRole('link', {
      name: handbook.reference,
    });
    await expect(link).toHaveAttribute('href', new RegExp(`/spaces/${space.key}/${handbook.id}$`));
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/spaces/${space.key}/${handbook.id}$`));
    await expect(page.getByTestId('kn-doc-page-title')).toHaveText(handbook.title);
  });

  test('an unknown space says so and leads back to the list', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/spaces/NOPE');
    await expect(page.getByTestId('kn-space-not-found')).toBeVisible();
    await page.getByTestId('kn-space-back').click();
    await expect(page).toHaveURL(/\/spaces$/);
    await expect(page.getByTestId('kn-spaces-empty')).toBeVisible();
  });
  test('the members dialog shows a long member name whole on a laptop', async ({
    page,
    newUser,
    newApi,
    adminApi,
  }) => {
    const manager = await newUser();
    const long = await createUser(newApi, adminApi, {
      username: uniq('u'),
      email: `${uniq('mail')}@example.test`,
      password: randomPassword(),
      firstName: 'Anne-Charlotte',
      lastName: 'de La Rochefoucauld',
    });
    const space = await createSpace(adminApi);
    await setMember(adminApi, space.id, manager.user.id, 'MANAGER');
    await setMember(adminApi, space.id, long.user.id, 'READER');

    await page.setViewportSize({ width: 1280, height: 900 });
    await openAs(page, manager.api, `/spaces/${space.key}`);
    await page.getByTestId('kn-space-members-button').click();
    const members = dialog(page);
    await expect(members.getByRole('columnheader').first()).toHaveText('Member');
    const name = members
      .getByTestId(`kn-space-members-row-${long.user.username}`)
      .getByTestId('kn-space-members-name');
    await expect(name).toBeVisible();
    expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });
});
