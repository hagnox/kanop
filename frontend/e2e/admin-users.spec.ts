// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import {
  dialog,
  expect,
  loginAs,
  openAs,
  pickOption,
  randomPassword,
  test,
  uniq,
  app,
} from './fixtures';

const USERS = '/settings/admin/users';

async function searchFor(page: Page, text: string) {
  await page.getByTestId('kn-admin-users-search-input').fill(text);
}

/** Searches and waits for the debounced reload, so that rows are not re-rendered under the next action. */
async function showOnly(page: Page, text: string, username: string) {
  await searchFor(page, text);
  const rows = page.getByTestId('kn-admin-users-table').locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-testid', `kn-admin-users-row-${username}`);
}

/** Opens the row menu (set password, enable / disable) and clicks the item. */
async function fromMenu(page: Page, username: string, item: string) {
  await page.getByTestId(`kn-admin-users-menu-button-${username}`).click();
  await page.getByTestId(`kn-admin-users-${item}-button-${username}`).click();
}

/** Each row is one line: the date and the actions do not wrap, and no row is taller than about two lines. */
async function expectCompactRows(page: Page, username: string) {
  const row = page.getByTestId(`kn-admin-users-row-${username}`);
  await expect(row).toBeVisible();
  const height = (await row.boundingBox())!.height;
  expect(height).toBeLessThanOrEqual(56);
  const date = row.getByTestId('kn-admin-users-last-login').locator('time');
  expect((await date.boundingBox())!.height).toBeLessThanOrEqual(24);
  const edit = (await page.getByTestId(`kn-admin-users-edit-button-${username}`).boundingBox())!;
  const menu = (await page.getByTestId(`kn-admin-users-menu-button-${username}`).boundingBox())!;
  expect(Math.abs(edit.y - menu.y)).toBeLessThan(2);
  expect(menu.x).toBeGreaterThan(edit.x);
}

/** Under 48rem each user is a card: every value and both actions are on screen, labelled, without a scroll. */
async function expectStackedRow(page: Page, username: string) {
  const row = page.getByTestId(`kn-admin-users-row-${username}`);
  await expect(row).toBeVisible();
  const width = page.viewportSize()!.width;
  for (const target of [
    row.getByTestId('kn-admin-users-email'),
    row.getByTestId('kn-admin-users-state'),
    row.getByTestId('kn-admin-users-last-login'),
    page.getByTestId(`kn-admin-users-edit-button-${username}`),
    page.getByTestId(`kn-admin-users-menu-button-${username}`),
  ]) {
    await expect(target).toBeInViewport();
    const box = (await target.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  await expect(row.getByTestId('kn-admin-users-last-login')).toHaveAttribute(
    'data-label',
    'Last sign-in',
  );
}

test.describe('Users administration', () => {
  test('a non-administrator sees no administration and gets no user data', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    expect((await api.send('GET', '/api/v1/admin/users')).status()).toBe(403);
    await openAs(page, api, USERS);
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-users-page')).toHaveCount(0);
  });

  test('an administrator reaches the users from the settings and searches and filters them', async ({
    page,
    adminApi,
    newUser,
  }) => {
    const { user } = await newUser();
    await openAs(page, adminApi, '/settings');
    await page.getByTestId('kn-admin-nav-users').click();
    await expect(page).toHaveURL(/\/settings\/admin\/users$/);
    await expect(page.getByTestId('kn-admin-nav-users')).toHaveAttribute('aria-current', 'page');

    await searchFor(page, user.lastName);
    const row = page.getByTestId(`kn-admin-users-row-${user.username}`);
    await expect(row).toBeVisible();
    await expect(page.getByTestId('kn-admin-users-table').locator('tbody tr')).toHaveCount(1);
    await expect(row.getByTestId('kn-admin-users-email')).toHaveText(user.email);
    await expect(row.getByTestId('kn-admin-users-state')).toHaveText('Enabled');

    await pickOption(page, 'kn-admin-users-state-filter', 'Disabled');
    await expect(page.getByTestId('kn-admin-users-empty')).toContainText(
      'No user matches these filters.',
    );

    await searchFor(page, 'x');
    await expect(page.getByTestId('kn-admin-users-search-hint')).toContainText(
      'at least 2 characters',
    );

    const search = page.getByTestId('kn-admin-users-search-input');
    await expect(search).toHaveJSProperty('type', 'text');
    const clear = page.locator('tui-textfield', { has: search }).getByRole('button');
    await expect(clear).toHaveCount(1);
    await clear.click();
    await expect(search).toHaveValue('');
  });

  test('an administrator creates a user without a password, edits it and sets its password', async ({
    page,
    adminApi,
    newApi,
  }) => {
    const username = uniq('new');
    const lastName = uniq('Created');
    const password = randomPassword();
    await openAs(page, adminApi, USERS);

    await page.getByTestId('kn-admin-users-create-button').click();
    await page.getByTestId('kn-user-form-username-input').fill(username);
    await page.getByTestId('kn-user-form-first-name-input').fill('Nora');
    await page.getByTestId('kn-user-form-last-name-input').fill(lastName);
    await page.getByTestId('kn-user-form-email-input').fill(`${username}@example.test`);
    await page.getByTestId('kn-user-form-submit-button').click();
    await expect(page.getByText('User created')).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);

    await showOnly(page, lastName, username);
    const row = page.getByTestId(`kn-admin-users-row-${username}`);
    await expect(row.getByTestId('kn-admin-users-no-password')).toBeVisible();
    await expect(row.getByTestId('kn-admin-users-last-login')).toHaveText('Never');

    await page.getByTestId(`kn-admin-users-edit-button-${username}`).click();
    await expect(page.getByTestId('kn-user-form-password-input')).toHaveCount(0);
    await page.getByTestId('kn-user-form-first-name-input').fill('Norah');
    await page.getByTestId('kn-user-form-submit-button').click();
    await expect(row.getByTestId('kn-admin-users-name')).toHaveText(`Norah ${lastName}`);

    await fromMenu(page, username, 'password');
    await page.getByTestId('kn-user-password-input').fill(password);
    await page.getByTestId('kn-user-password-confirm-input').fill(password);
    await page.getByTestId('kn-user-password-submit-button').click();
    await expect(page.getByText('Password set')).toBeVisible();
    await expect(row.getByTestId('kn-admin-users-no-password')).toHaveCount(0);

    const api = await newApi();
    await api.login(username, password);
    expect((await api.get<{ username: string }>('/api/v1/me')).username).toBe(username);
  });

  test('a duplicate username is shown under its field', async ({ page, adminApi, newUser }) => {
    const { user } = await newUser();
    await openAs(page, adminApi, USERS);
    await page.getByTestId('kn-admin-users-create-button').click();
    await page.getByTestId('kn-user-form-username-input').fill(user.username);
    await page.getByTestId('kn-user-form-first-name-input').fill('Dup');
    await page.getByTestId('kn-user-form-last-name-input').fill('Licate');
    await page.getByTestId('kn-user-form-email-input').fill(`${uniq('dup')}@example.test`);
    await page.getByTestId('kn-user-form-submit-button').click();
    await expect(page.getByTestId('kn-user-form-username-error')).toContainText(
      'This username is already taken.',
    );
    await expect(dialog(page)).toBeVisible();
  });

  test('an e-mail already used by another account is shown under its field on edit', async ({
    page,
    adminApi,
    newUser,
  }) => {
    const { user } = await newUser();
    const { user: other } = await newUser();
    await openAs(page, adminApi, USERS);
    await showOnly(page, user.lastName, user.username);
    await page.getByTestId(`kn-admin-users-edit-button-${user.username}`).click();
    await page.getByTestId('kn-user-form-email-input').fill(other.email);
    await page.getByTestId('kn-user-form-submit-button').click();
    await expect(page.getByTestId('kn-user-form-email-error')).toContainText(
      'This email address is already used.',
    );
    await expect(dialog(page)).toBeVisible();
  });

  test('an administrator disables a user after a confirmation and enables it again', async ({
    page,
    adminApi,
    newUser,
    newApi,
  }) => {
    const { user } = await newUser();
    await openAs(page, adminApi, USERS);

    await showOnly(page, 'e2e.admin', 'e2e.admin');
    const self = page.getByTestId('kn-admin-users-row-e2e.admin');
    await expect(self.getByTestId('kn-admin-users-admin-badge')).toBeVisible();
    await page.getByTestId('kn-admin-users-menu-button-e2e.admin').click();
    await expect(page.getByTestId('kn-admin-users-password-button-e2e.admin')).toBeVisible();
    await expect(page.getByTestId('kn-admin-users-disable-button-e2e.admin')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await showOnly(page, user.lastName, user.username);
    const row = page.getByTestId(`kn-admin-users-row-${user.username}`);
    await fromMenu(page, user.username, 'disable');
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText(
      `${user.username} can no longer sign in`,
    );
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(row.getByTestId('kn-admin-users-state')).toHaveText('Disabled');
    await expect(newApi().then((api) => api.login(user.username, user.password))).rejects.toThrow();

    await fromMenu(page, user.username, 'enable');
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(row.getByTestId('kn-admin-users-state')).toHaveText('Enabled');
    await (await newApi()).login(user.username, user.password);
  });

  test('an administrator makes a user administrator, then removes the right', async ({
    page,
    browser,
    adminApi,
    newUser,
  }) => {
    const { user, api } = await newUser();
    expect((await api.send('GET', '/api/v1/admin/users')).status()).toBe(403);
    await openAs(page, adminApi, USERS);
    await showOnly(page, user.lastName, user.username);
    const row = page.getByTestId(`kn-admin-users-row-${user.username}`);
    await expect(row.getByTestId('kn-admin-users-admin-badge')).toHaveCount(0);

    await fromMenu(page, user.username, 'grant-admin');
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText(
      `${user.username} gets every right in Kanop`,
    );
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(row.getByTestId('kn-admin-users-admin-badge')).toBeVisible();
    // The session opened before the grant ended; a new sign-in carries the right.
    expect((await api.send('GET', '/api/v1/me')).status()).toBe(401);
    const promoted = await browser.newPage();
    await loginAs(promoted, user);
    await promoted.goto(app(USERS));
    await expect(promoted.getByTestId('kn-admin-users-page')).toBeVisible();

    await fromMenu(page, user.username, 'revoke-admin');
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText(
      `${user.username} keeps the account`,
    );
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(row.getByTestId('kn-admin-users-admin-badge')).toHaveCount(0);
    await promoted.reload();
    await expect(promoted).toHaveURL(/\/login/);
    await loginAs(promoted, user);
    await promoted.goto(app(USERS));
    await expect(promoted).toHaveURL(/\/settings\/display$/);
    await promoted.close();
  });

  test('the last active administrator is offered no revoke, and a refused revoke is shown', async ({
    page,
    adminApi,
  }) => {
    // The e2e run shares its administrators: the list answer says who is the last one.
    let last = true;
    await page.route(/\/api\/v1\/admin\/users\?/, async (route) => {
      const response = await route.fetch();
      const answer = (await response.json()) as { items: { username: string }[] };
      const items = answer.items.map((user) => ({
        ...user,
        lastAdministrator: last && user.username === 'e2e.admin',
      }));
      await route.fulfill({ response, json: { ...answer, items } });
    });
    await openAs(page, adminApi, USERS);
    await showOnly(page, 'e2e.admin', 'e2e.admin');
    await page.getByTestId('kn-admin-users-menu-button-e2e.admin').click();
    await expect(page.getByTestId('kn-admin-users-password-button-e2e.admin')).toBeVisible();
    await expect(page.getByTestId('kn-admin-users-revoke-admin-button-e2e.admin')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Another administrator revoked theirs meanwhile: the server refuses, the page says why.
    last = false;
    await page.route('**/api/v1/admin/users/*/admin', (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'LAST_ADMINISTRATOR', message: 'last' }),
      }),
    );
    await page.reload();
    await showOnly(page, 'e2e.admin', 'e2e.admin');
    await fromMenu(page, 'e2e.admin', 'revoke-admin');
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText(
      'You are signed out now',
    );
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(
      page.getByText('The last enabled administrator keeps the administrator right'),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/admin\/users$/);
    await expect(
      page.getByTestId('kn-admin-users-row-e2e.admin').getByTestId('kn-admin-users-admin-badge'),
    ).toBeVisible();
  });
});

test.describe('Pending accounts', () => {
  test('an administrator finds a self-registered account by the Pending filter and activates it', async ({
    page,
    adminApi,
    newApi,
    newUser,
  }) => {
    const pending = {
      username: uniq('p'),
      email: `${uniq('pending')}@example.test`,
      password: randomPassword(),
      firstName: 'Pat',
      lastName: uniq('Pending'),
    };
    const visitor = await newApi();
    await visitor.ctx.get(app('/api/v1/auth/config'));
    await visitor.post('/api/v1/auth/register', pending);
    await expect(
      newApi().then((api) => api.login(pending.username, pending.password)),
    ).rejects.toThrow();
    const { api: colleague } = await newUser();
    expect(await colleague.get<unknown[]>(`/api/v1/users?query=${pending.username}`)).toEqual([]);

    await openAs(page, adminApi, '/settings');
    await page.getByTestId('kn-admin-nav-users').click();
    await expect(page).toHaveURL(/\/settings\/admin\/users$/);
    await pickOption(page, 'kn-admin-users-state-filter', 'Pending');
    await showOnly(page, pending.lastName, pending.username);
    const row = page.getByTestId(`kn-admin-users-row-${pending.username}`);
    await expect(row.getByTestId('kn-admin-users-pending')).toHaveText('Pending');

    await page.goto(app(USERS));
    await page.reload();
    await showOnly(page, pending.lastName, pending.username);
    await fromMenu(page, pending.username, 'activate');
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText(
      `${pending.username} never confirmed the e-mail address`,
    );
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(row.getByTestId('kn-admin-users-pending')).toHaveCount(0);
    await expect(row.getByTestId('kn-admin-users-state')).toHaveText('Enabled');

    await page.getByTestId(`kn-admin-users-menu-button-${pending.username}`).click();
    await expect(
      page.getByTestId(`kn-admin-users-password-button-${pending.username}`),
    ).toBeVisible();
    await expect(
      page.getByTestId(`kn-admin-users-activate-button-${pending.username}`),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');

    await (await newApi()).login(pending.username, pending.password);
    expect(await colleague.get<unknown[]>(`/api/v1/users?query=${pending.username}`)).toHaveLength(
      1,
    );
  });
});

test.describe('Users administration layout', () => {
  for (const width of [1280, 768, 600]) {
    test(`rows are readable at ${width} px from a direct link, a reload and (wide) the menu`, async ({
      page,
      adminApi,
      newUser,
    }) => {
      const { user } = await newUser();
      await adminApi.put(`/api/v1/admin/users/${user.id}`, {
        username: user.username,
        email: `${user.username}.with.a.rather.long.address@example.test`,
        firstName: 'Alexandrine-Marie',
        lastName: `de La Rochefoucauld-Montmorency ${user.lastName}`,
      });
      await page.setViewportSize({ width, height: 900 });
      const expectRows = width >= 1280 ? expectCompactRows : expectStackedRow;

      await openAs(page, adminApi, '/projects');
      // Below 768 px the settings sidebar is a closed drawer: the page is reached by its address.
      if (width >= 768) {
        await page.getByTestId('kn-shell-user-menu-button').click();
        await page.getByTestId('kn-shell-settings-button').click();
        await page.getByTestId('kn-admin-nav-users').click();
        await expect(page).toHaveURL(/\/settings\/admin\/users$/);
        await showOnly(page, user.username, user.username);
        await expectRows(page, user.username);
      }

      await page.goto(app(USERS));
      await showOnly(page, user.username, user.username);
      await expectRows(page, user.username);
      await page.reload();
      await showOnly(page, user.username, user.username);
      await expectRows(page, user.username);

      const scroll = page.getByTestId('kn-admin-users-table').locator('xpath=..');
      const fits = await scroll.evaluate((element) => element.scrollWidth <= element.clientWidth);
      expect(fits).toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }

  test('row actions are reached with the keyboard and named after the user', async ({
    page,
    adminApi,
    newUser,
  }) => {
    const { user } = await newUser();
    await openAs(page, adminApi, USERS);
    await showOnly(page, user.lastName, user.username);
    const row = page.getByTestId(`kn-admin-users-row-${user.username}`);
    await expect(row.getByRole('button', { name: `Edit ${user.username}` })).toBeVisible();
    const more = row.getByRole('button', { name: `More actions for ${user.username}` });
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: 'Set password' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Disable' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Set password' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Make administrator' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Disable' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('kn-confirm-dialog-content')).toContainText(user.username);
    await page.keyboard.press('Escape');
    await expect(row.getByTestId('kn-admin-users-state')).toHaveText('Enabled');
  });
});
