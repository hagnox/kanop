// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import {
  app,
  choosePreference,
  expect,
  instanceKey,
  loginAs,
  notification,
  randomPassword,
  test,
  uniq,
} from './fixtures';

// The e2e server has no mail server: registration is open and a new account waits for an administrator.
const awaitsApproval =
  'Registration received. This server does not send e-mail, so an administrator activates new accounts: you can sign in once yours is activated.';

test.describe('authentication', () => {
  test('anonymous visitor is redirected to login with a returnUrl', async ({ page }) => {
    await page.goto('projects/1/backlog');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprojects%2F1%2Fbacklog$/);
    await expect(page.getByTestId('kn-login-form')).toBeVisible();
  });

  async function register(page: Page, username: string, email: string, password: string) {
    await page.getByTestId('kn-register-username-input').fill(username);
    await page.getByTestId('kn-register-firstname-input').fill('Rita');
    await page.getByTestId('kn-register-lastname-input').fill('Register');
    await page.getByTestId('kn-register-email-input').fill(email);
    await page.getByTestId('kn-register-password-input').fill(password);
    await page.getByTestId('kn-register-submit-button').click();
  }

  test('registration without a mail server waits for an administrator: sign-in is refused until then', async ({
    page,
  }) => {
    const username = uniq('reg');
    const email = `${username}@example.test`;
    const password = randomPassword();
    await page.goto('register');
    await register(page, username, email, password);
    await expect(page.getByTestId('kn-register-confirmation')).toHaveText(awaitsApproval);
    await expect(page.getByTestId('kn-register-username-input')).toHaveCount(0);
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByTestId('kn-register-resend-button')).toHaveCount(0);

    await page.getByTestId('kn-register-login-link').click();
    await page.getByTestId('kn-login-username-input').fill(username);
    await page.getByTestId('kn-login-password-input').fill(password);
    await page.getByTestId('kn-login-submit-button').click();
    await expect(notification(page, 'Incorrect username or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('registration with a taken e-mail answers like a new one and creates nothing', async ({
    page,
    newUser,
  }) => {
    const { user } = await newUser();
    const username = uniq('reg');
    const password = randomPassword();
    await page.goto('login');
    await page.getByTestId('kn-login-register-link').click();
    await expect(page).toHaveURL(/\/register$/);
    await page.reload();
    await register(page, username, user.email.toUpperCase(), password);
    await expect(page.getByTestId('kn-register-confirmation')).toHaveText(awaitsApproval);
    await expect(page.getByText(/already used/)).toHaveCount(0);

    await page.getByTestId('kn-register-login-link').click();
    await page.getByTestId('kn-login-username-input').fill(username);
    await page.getByTestId('kn-login-password-input').fill(password);
    await page.getByTestId('kn-login-submit-button').click();
    await expect(notification(page, 'Incorrect username or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the activation page asks for a new link with one answer for every address', async ({
    page,
    newUser,
  }) => {
    const { user } = await newUser();
    const texts: string[] = [];
    for (const email of [user.email, `${uniq('nobody')}@example.test`]) {
      await page.goto('login');
      await page.getByTestId('kn-login-verify-link').click();
      await expect(page).toHaveURL(/\/verify-email$/);
      await expect(page.getByTestId('kn-verify-invalid')).toHaveCount(0);
      await page.getByTestId('kn-verify-email-input').fill(email);
      await page.getByTestId('kn-verify-submit-button').click();
      const confirmation = page.getByTestId('kn-verify-confirmation');
      await expect(confirmation).toBeVisible();
      texts.push((await confirmation.innerText()).trim());
    }
    expect(texts[0]).toBe(texts[1]);
    expect(texts[0]).toContain('If an account waits for its activation at this address');
    await page.getByTestId('kn-verify-login-link').click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('an unusable activation link says so, leaves the address bar and offers a new one', async ({
    page,
  }) => {
    await page.goto('verify-email?token=not-a-real-token');
    await expect(page.getByTestId('kn-verify-invalid')).toContainText(
      'This activation link is invalid, expired or already used',
    );
    await expect(page).toHaveURL(/\/verify-email$/);
    await expect(page.getByTestId('kn-verify-email-input')).toBeVisible();

    await page.getByTestId('kn-preferences-language-fr-button').click();
    await expect(page.getByTestId('kn-verify-invalid')).toContainText(
      "Ce lien d'activation est invalide",
    );

    await page.reload();
    await expect(page.getByTestId('kn-verify-invalid')).toHaveCount(0);
    await expect(page.getByTestId('kn-verify-email-input')).toBeVisible();
  });

  test('a usable activation link confirms the account once and leads to the sign-in', async ({
    page,
  }) => {
    // The real token is only in the mail (no mailbox in e2e, its redemption is covered by register-api.feature):
    // the server's answer to a usable token is simulated, the request it receives is checked.
    const token = 'e2e-activation-token';
    let confirmations = 0;
    await page.route('**/api/v1/auth/registration/confirm', async (route) => {
      confirmations++;
      expect(route.request().postDataJSON()).toEqual({ token });
      await route.fulfill({ status: 204 });
    });
    await page.goto(`verify-email?token=${token}`);
    await expect(page.getByTestId('kn-verify-confirmed')).toContainText(
      'Your e-mail address is confirmed. You can now sign in.',
    );
    await expect(page).toHaveURL(/\/verify-email$/);

    await page.reload();
    await expect(page.getByTestId('kn-verify-confirmed')).toHaveCount(0);
    await expect(page.getByTestId('kn-verify-email-input')).toBeVisible();
    expect(confirmations).toBe(1);

    await page.goto(`verify-email?token=${token}`);
    await page.getByTestId('kn-verify-login-button').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('kn-login-form')).toBeVisible();
  });

  test('registration refuses a duplicate username and a short password', async ({
    page,
    newUser,
  }) => {
    const { user } = await newUser();
    await page.goto('register');
    await page.getByTestId('kn-register-username-input').fill(user.username);
    await page.getByTestId('kn-register-firstname-input').fill('Dup');
    await page.getByTestId('kn-register-lastname-input').fill('Licate');
    await page.getByTestId('kn-register-email-input').fill(`${uniq('other')}@example.test`);
    await page.getByTestId('kn-register-password-input').fill('short');
    await page.getByTestId('kn-register-submit-button').click();
    await expect(page.getByTestId('kn-register-form')).toContainText('At least 12 characters');
    await expect(page).toHaveURL(/\/register$/);

    await page.getByTestId('kn-register-password-input').fill(randomPassword());
    await page.getByTestId('kn-register-submit-button').click();
    await expect(notification(page, 'This username is already taken.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('wrong password shows an error and stays on the login page', async ({ page, newUser }) => {
    const { user } = await newUser();
    await page.goto('login');
    await page.getByTestId('kn-login-username-input').fill(user.username);
    await page.getByTestId('kn-login-password-input').fill(randomPassword());
    await page.getByTestId('kn-login-submit-button').click();
    await expect(notification(page, 'Incorrect username or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('login lands on projects, survives a reload, honors returnUrl and logs out', async ({
    page,
    newUser,
  }) => {
    const { user, api } = await newUser();
    const project = await api.createProject();

    await page.goto(`projects/${project.id}/settings`);
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
    await page.getByTestId('kn-login-username-input').fill(user.username);
    await page.getByTestId('kn-login-password-input').fill(user.password);
    await page.getByTestId('kn-login-submit-button').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/general$`));

    await page.goto('login');
    await loginAs(page, user);
    await expect(page.getByTestId('kn-projects-page')).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByTestId('kn-projects-page')).toBeVisible();

    const userMenu = page.getByTestId('kn-shell-user-menu-button');
    await expect(userMenu).toHaveAccessibleName(`${user.firstName} ${user.lastName}, user menu`);
    await userMenu.click();
    await expect(page.getByTestId('kn-shell-user-menu-name')).toHaveText(
      `${user.firstName} ${user.lastName}`,
    );
    await expect(page.getByTestId('kn-shell-user-menu-meta')).toHaveText(user.username);
    await expect(page.getByTestId('kn-shell-my-tasks-button')).toBeFocused();
    await page.getByTestId('kn-shell-logout-button').click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('projects');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprojects$/);
  });

  test('language choice persists across reloads', async ({ page, newUser }) => {
    const { user } = await newUser();
    await loginAs(page, user);
    await expect(page.getByTestId('kn-projects-page')).toContainText('Projects');

    await choosePreference(page, 'language', 'fr');
    await expect(page.getByTestId('kn-profile-preferences-page')).toContainText('Affichage');
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), instanceKey('kn-lang')))
      .toBe('fr');

    await page.reload();
    await expect(page.getByTestId('kn-profile-preferences-page')).toContainText('Affichage');
    await page.getByTestId('kn-shell-logo').click();
    await expect(page.getByTestId('kn-projects-page')).toContainText('Projets');

    await choosePreference(page, 'language', 'en');
    await page.getByTestId('kn-shell-logo').click();
    await expect(page.getByTestId('kn-projects-page')).toContainText('Projects');
  });

  test('theme switch applies light and dark and persists', async ({ page, newUser }) => {
    const { user } = await newUser();
    await loginAs(page, user);

    await choosePreference(page, 'theme', 'dark');
    await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), instanceKey('kn-theme')))
      .toBe('true');
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');

    await choosePreference(page, 'theme', 'light');
    await expect(page.locator('body')).not.toHaveAttribute('tuitheme', 'dark');
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), instanceKey('kn-theme')))
      .toBe('false');
    await page.reload();
    await expect(page.locator('body')).not.toHaveAttribute('tuitheme', 'dark');
  });

  test('repeated failures make the sign-in wait, without blocking the tokens', async ({
    page,
    newUser,
    newApi,
  }) => {
    const { user, api } = await newUser();
    await page.goto('login');
    await page.getByTestId('kn-login-username-input').fill(user.username);
    const throttled = notification(
      page,
      /Too many failed sign-in attempts\. Try again in \d+ min\./,
    );
    for (let attempt = 0; attempt < 8 && !(await throttled.isVisible()); attempt++) {
      await page.getByTestId('kn-login-password-input').fill(randomPassword());
      await page.getByTestId('kn-login-submit-button').click();
      await expect(
        page.getByText(/Incorrect username or password\.|Too many failed sign-in attempts/).first(),
      ).toBeVisible();
      await page.waitForTimeout(150);
    }
    await expect(throttled).toBeVisible();

    await page.getByTestId('kn-login-password-input').fill(user.password);
    await page.getByTestId('kn-login-submit-button').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(throttled).toBeVisible();

    const token = await api.post<{ token: string }>('/api/v1/me/tokens', {
      name: uniq('pat'),
      scopes: ['kanop.api'],
    });
    const bearer = await newApi();
    const me = await bearer.ctx.get(app('/api/v1/me'), {
      headers: { Authorization: `Bearer ${token.token}`, Accept: 'application/json' },
    });
    expect(me.status()).toBe(200);

    await page.getByTestId('kn-preferences-language-fr-button').click();
    await page.getByTestId('kn-login-submit-button').click();
    await expect(
      notification(page, /Trop de tentatives de connexion échouées\. Réessayez dans \d+ min\./),
    ).toBeVisible();
  });
});
