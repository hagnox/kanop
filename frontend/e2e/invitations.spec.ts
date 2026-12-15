// SPDX-License-Identifier: AGPL-3.0-only
import { app, expect, notification, openAs, randomPassword, test, uniq } from './fixtures';

test.describe('invitations', () => {
  test('without a mail server the link of an invitation is shown, and it registers the invited address into the project', async ({
    page,
    browser,
    newUser,
    adminApi,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    const username = uniq('inv');
    const email = `${username}@example.test`;
    const password = randomPassword();

    await openAs(page, owner.api, `/projects/${project.id}/members`);
    const panel = page.getByTestId('kn-project-invitations');
    await expect(panel.getByTestId('kn-project-invitations-empty')).toBeVisible();
    await panel.getByTestId('kn-project-invitations-email-input').fill(email);
    await expect(panel.getByTestId('kn-project-invitations-role-select')).toHaveValue(
      'Stakeholder',
    );
    await panel.getByTestId('kn-project-invitations-invite-button').click();
    await expect(panel.getByTestId('kn-project-invitations-link-notice')).toContainText(email);
    await expect(panel.getByTestId(`kn-project-invitations-row-${email}`)).toBeVisible();
    const link = await panel.getByTestId('kn-project-invitations-link').inputValue();
    const url = new URL(link);
    expect(url.pathname).toMatch(/\/register$/);

    const guest = await (await browser.newContext()).newPage();
    await guest.goto(app(`/register${url.search}`));
    await expect(guest.getByTestId('kn-register-invitation')).toContainText(project.name);
    await expect(guest.getByTestId('kn-register-email-input')).toHaveValue(email);
    await expect(guest.getByTestId('kn-register-email-input')).toBeDisabled();
    await expect(guest).toHaveURL(/\/register$/);
    await guest.getByTestId('kn-register-username-input').fill(username);
    await guest.getByTestId('kn-register-firstname-input').fill('Ivy');
    await guest.getByTestId('kn-register-lastname-input').fill('Invited');
    await guest.getByTestId('kn-register-password-input').fill(password);
    await guest.getByTestId('kn-register-submit-button').click();
    await expect(guest.getByTestId('kn-register-confirmation')).toContainText(
      'an administrator activates new accounts',
    );
    const { items } = await adminApi.get<{ items: { id: number }[] }>(
      `/api/v1/admin/users?query=${username}`,
    );
    await adminApi.post(`/api/v1/admin/users/${items[0].id}/activation`);
    await guest.goto(app('/login'));
    await guest.getByTestId('kn-login-username-input').fill(username);
    await guest.getByTestId('kn-login-password-input').fill(password);
    await guest.getByTestId('kn-login-submit-button').click();
    await expect(guest).toHaveURL(/\/projects$/);
    await expect(guest.getByText(project.name)).toBeVisible();

    await page.reload();
    await expect(page.getByTestId(`kn-project-members-row-${username}`)).toContainText(
      'Stakeholder',
    );
    await expect(panel.getByTestId('kn-project-invitations-empty')).toBeVisible();
  });

  test('a revoked invitation link no longer registers anyone', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const team = await owner.api.createTeam();
    const email = `${uniq('inv')}@example.test`;

    await openAs(page, owner.api, `/teams/${team.id}`);
    const panel = page.getByTestId('kn-team-invitations');
    await panel.getByTestId('kn-team-invitations-email-input').fill(email);
    await panel.getByTestId('kn-team-invitations-invite-button').click();
    const first = await panel.getByTestId('kn-team-invitations-link').inputValue();
    await panel.getByTestId(`kn-team-invitations-renew-${email}`).click();
    await expect(panel.getByTestId('kn-team-invitations-link')).not.toHaveValue(first);
    const link = new URL(await panel.getByTestId('kn-team-invitations-link').inputValue());
    await panel.getByTestId(`kn-team-invitations-revoke-${email}`).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(panel.getByTestId('kn-team-invitations-empty')).toBeVisible();

    const guest = await (await browser.newContext()).newPage();
    await guest.goto(app(`/register${link.search}`));
    await expect(guest.getByTestId('kn-register-invitation-invalid')).toBeVisible();
    await expect(guest.getByTestId('kn-register-email-input')).toBeEnabled();
  });
});
