// SPDX-License-Identifier: AGPL-3.0-only
import type { Page } from '@playwright/test';
import {
  type Api,
  app,
  chooseUserMenuEntry,
  expect,
  instanceKey,
  notification,
  openAs,
  test,
  uniq,
} from './fixtures';

test.describe('linked accounts', () => {
  test('shows the empty state and no provider when SSO is not configured', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/settings/security');
    await expect(page.getByTestId('kn-linked-accounts-page')).toBeVisible();
    await expect(page.getByTestId('kn-linked-accounts-empty')).toContainText(
      'No external provider is configured.',
    );
    await expect(page.getByTestId('kn-linked-accounts-list')).toHaveCount(0);
    await expect(page.getByTestId('kn-linked-accounts-available')).toHaveCount(0);
  });

  test('the login page shows no SSO button', async ({ page }) => {
    await page.goto(app('/login'));
    await expect(page.getByTestId('kn-login-form')).toBeVisible();
    await expect(page.getByTestId('kn-login-sso-list')).toHaveCount(0);
    await expect(page.getByTestId('kn-login-sso-separator')).toHaveCount(0);
  });

  test('the settings open the page', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/projects');
    await chooseUserMenuEntry(page, 'settings');
    await page.getByTestId('kn-settings-nav-security').click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    await expect(page.getByTestId('kn-linked-accounts-page')).toBeVisible();
  });

  test('the link outcome query parameters raise notifications and are cleared', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/settings/security?linked=1');
    await expect(page.getByText('Account linked.').first()).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/security$/);

    await page.goto(app('/settings/security?error=identity_already_linked'));
    await expect(
      page.getByText('This external identity is already linked to an account.').first(),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/security$/);
  });

  test('the SSO login failure parameter raises a notification', async ({ page }) => {
    await page.goto(app('/login?error=sso_not_linked'));
    await expect(
      page.getByText('No Kanop account is linked to this identity').first(),
    ).toBeVisible();
  });
});

test.describe('preferences on public pages', () => {
  const pages: [string, string, string][] = [
    ['login', '/login', 'Sign in'],
    ['register', '/register', 'Create an account'],
    ['forgot-password', '/forgot-password', 'Forgot your password?'],
    ['reset-password', '/reset-password?token=x', 'Choose a new password'],
    ['verify-email', '/verify-email', 'Activate your account'],
    ['confirm-email', '/confirm-email', 'New e-mail address'],
  ];

  for (const [name, path, english] of pages) {
    test(`language and theme switches persist on ${name}`, async ({ page }) => {
      await page.goto(app(path));
      await expect(page.getByTestId('kn-preferences-language-switch')).toBeVisible();
      const heading = page.locator('h1').first();
      await expect(heading).toContainText(english);

      await page.getByTestId('kn-preferences-language-fr-button').click();
      await expect
        .poll(() => page.evaluate((key) => localStorage.getItem(key), instanceKey('kn-lang')))
        .toBe('fr');
      await expect(heading).not.toContainText(english);

      await page.getByTestId('kn-preferences-theme-dark-button').click();
      await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');

      await page.reload();
      await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');
      await expect(heading).not.toContainText(english);

      await page.getByTestId('kn-preferences-language-en-button').click();
      await page.getByTestId('kn-preferences-theme-light-button').click();
      await expect(heading).toContainText(english);
      await expect(page.locator('body')).not.toHaveAttribute('tuitheme', 'dark');
      await expect
        .poll(() => page.evaluate((key) => localStorage.getItem(key), instanceKey('kn-lang')))
        .toBe('en');
    });
  }
});

test.describe('profile and the way back to the project', () => {
  test('the header leads back to the last project page, browser back still works', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ privateProject: true });
    await openAs(page, api, `/projects/${project.id}/backlog`);
    await expect(page.getByTestId('kn-project-name')).toBeVisible();
    await expect(page.getByTestId('kn-shell-back-to-project')).toHaveCount(0);

    await chooseUserMenuEntry(page, 'profile');
    await expect(page.getByTestId('kn-profile-info-page')).toBeVisible();
    await chooseUserMenuEntry(page, 'settings');
    await page.getByTestId('kn-settings-nav-tokens').click();
    await expect(page).toHaveURL(/\/settings\/tokens$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/settings\/display$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/profile$/);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
    await page.goForward();

    await page.getByTestId('kn-shell-back-to-project').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/backlog$`));
    await chooseUserMenuEntry(page, 'settings');
    await page.getByTestId('kn-settings-nav-notifications').click();
    await expect(page).toHaveURL(/\/settings\/notifications$/);
    await expect(page.getByTestId('kn-shell-back-to-project')).toBeVisible();
    await page.getByTestId('kn-shell-logo').click();
    await expect(page).toHaveURL(/\/projects$/);
  });

  async function profileFrom(page: Page, api: Api, path: string) {
    await openAs(page, api, path);
    await chooseUserMenuEntry(page, 'profile');
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByTestId('kn-profile-info-page')).toBeVisible();
    await expect(page.getByTestId('kn-account-sidebar')).toHaveCount(0);
  }

  test('the avatar menu opens the profile from every settings page', async ({ page, newUser }) => {
    const { api } = await newUser();
    const team = await api.createTeam();
    for (const path of [
      '/teams',
      `/teams/${team.id}`,
      '/settings/display',
      '/settings/notifications',
      '/settings/tokens',
      '/settings/security',
    ]) {
      await profileFrom(page, api, path);
    }
  });

  test('the avatar menu leads an administrator from the administration to the profile', async ({
    page,
    adminApi,
  }) => {
    for (const section of ['scripting', 'users', 'branding']) {
      await profileFrom(page, adminApi, `/settings/admin/${section}`);
    }
  });
});

test.describe('header notifications and profile edit', () => {
  test('the bell counts the activity of the other members and lists it by project', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const story = await owner.api.createStory(project.id);

    await openAs(page, member.api, '/projects');
    await expect(page.getByTestId('kn-shell-notifications-count')).toHaveText('1');
    await page.getByTestId('kn-shell-notifications-button').click();
    await expect(page.getByTestId(`kn-shell-notifications-project-${project.id}`)).toBeVisible();
    const link = page.locator(`[data-testid$="-link"]`, { hasText: story.name });
    await expect(link).toBeVisible();
    await expect(page.getByTestId('kn-shell-notifications-count')).toHaveCount(0);
    await link.click();
    await expect(page).toHaveURL(
      new RegExp(`/projects/${project.pkey}/backlog\\?story=${story.id}$`),
    );
    await expect(page.getByTestId('kn-shell-notifications-panel')).toHaveCount(0);
  });

  test('the profile edits the name, and the e-mail settings live in the settings', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/profile');
    await page.getByTestId('kn-profile-info-last-name-input').fill('Renamed');
    await page.getByTestId('kn-profile-info-save-button').click();
    await expect(notification(page, 'Profile saved.')).toBeVisible();
    await expect(page.getByTestId('kn-profile-info-name')).toContainText('Renamed');

    await chooseUserMenuEntry(page, 'settings');
    await page.getByTestId('kn-settings-nav-notifications').click();
    await expect(page.getByTestId('kn-notification-settings-email-switch')).toBeVisible();
    await expect(page.getByTestId('kn-settings-nav-notifications')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByTestId('kn-settings-nav-security').click();
    await expect(page.getByTestId('kn-profile-password-form')).toBeVisible();
  });

  test('an e-mail change needs the current password, a wrong one is shown under its field', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    const email = `${uniq('mail')}@example.test`;
    await openAs(page, api, '/profile');
    const password = page.getByTestId('kn-profile-info-current-password-input');
    const error = page.getByTestId('kn-profile-info-current-password-error');
    await expect(page.getByTestId('kn-profile-info-email-input')).toHaveValue(user.email);
    await expect(password).toHaveCount(0);

    await page.getByTestId('kn-profile-info-email-input').fill(email);
    await expect(page.getByTestId('kn-profile-info-current-password-hint')).toContainText(
      'Your current password confirms the change.',
    );
    await page.getByTestId('kn-profile-info-save-button').click();
    await expect(error).toHaveText('This field is required');

    await password.fill('not-the-password-at-all');
    await page.getByTestId('kn-profile-info-save-button').click();
    await expect(error).toHaveText('The password is incorrect.');
    expect((await api.get<{ email: string }>('/api/v1/me')).email).toBe(user.email);

    await password.fill(user.password);
    await page.getByTestId('kn-profile-info-save-button').click();
    await expect(
      notification(
        page,
        `Check ${email}: the new address applies once you follow the link sent there.`,
      ),
    ).toBeVisible();
    await expect(page.getByTestId('kn-profile-info-email-input')).toHaveValue(user.email);
    await expect(page.getByTestId('kn-profile-info-pending-email-text')).toHaveText(
      `Waiting for the confirmation of ${email}`,
    );
    await expect(password).toHaveCount(0);
    expect(await api.get<{ email: string; pendingEmail: string }>('/api/v1/me')).toMatchObject({
      email: user.email,
      pendingEmail: email,
    });
  });

  test('the profile keeps a pending e-mail change across a reload, mails its link again and cancels it', async ({
    page,
    newUser,
  }) => {
    const { api, user } = await newUser();
    const email = `${uniq('pending')}@example.test`;
    await openAs(page, api, '/profile');
    await page.getByTestId('kn-profile-info-email-input').fill(email);
    await page.getByTestId('kn-profile-info-current-password-input').fill(user.password);
    await page.getByTestId('kn-profile-info-save-button').click();
    const pending = page.getByTestId('kn-profile-info-pending-email');
    await expect(pending).toContainText(email);

    await page.reload();
    await expect(pending).toContainText(email);
    await expect(page.getByTestId('kn-profile-info-email-input')).toHaveValue(user.email);

    await page.getByTestId('kn-profile-info-pending-resend-button').click();
    await expect(notification(page, 'A new link has been sent.')).toBeVisible();
    await expect(pending).toBeVisible();

    await page.getByTestId('kn-profile-info-pending-cancel-button').click();
    await expect(notification(page, 'The e-mail change was canceled.')).toBeVisible();
    await expect(pending).toHaveCount(0);
    expect((await api.get<{ pendingEmail: string | null }>('/api/v1/me')).pendingEmail).toBeNull();

    await page.reload();
    await expect(page.getByTestId('kn-profile-info-email-input')).toHaveValue(user.email);
    await expect(pending).toHaveCount(0);
  });

  test('the link of an e-mail change confirms the address once, then leads to the profile', async ({
    page,
    newUser,
  }) => {
    // The real token is only in the mail (no mailbox in e2e, its redemption is covered by
    // email-change-api.feature): the server's answer to a usable token is simulated, its request is checked.
    const { api } = await newUser();
    const token = 'e2e-email-change-token';
    let confirmations = 0;
    await page.route('**/api/v1/auth/email-change/confirm', async (route) => {
      confirmations++;
      expect(route.request().postDataJSON()).toEqual({ token });
      await route.fulfill({ status: 204 });
    });
    await openAs(page, api, `/confirm-email?token=${token}`);
    await expect(page.getByTestId('kn-confirm-email-confirmed')).toContainText(
      'Your new e-mail address is confirmed and now used for your account.',
    );
    await expect(page).toHaveURL(/\/confirm-email$/);

    await page.reload();
    await expect(page.getByTestId('kn-confirm-email-error')).toHaveAttribute(
      'data-outcome',
      'invalid',
    );
    expect(confirmations).toBe(1);

    await page.getByTestId('kn-confirm-email-profile-button').click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByTestId('kn-profile-info-page')).toBeVisible();
  });

  test('a used e-mail change link says so, signed out too', async ({ page }) => {
    await page.goto(app('/confirm-email?token=not-a-real-token'));
    await expect(page.getByTestId('kn-confirm-email-error')).toContainText(
      'This link is invalid, expired or already used.',
    );
    await page.getByTestId('kn-confirm-email-profile-button').click();
    await expect(page).toHaveURL(/\/login/);
  });
});
