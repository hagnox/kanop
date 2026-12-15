// SPDX-License-Identifier: AGPL-3.0-only
import { Request } from '@playwright/test';
import { expect, test, uniq, app } from './fixtures';

test.describe('password reset', () => {
  test('the login page links to the forgot-password page and back', async ({ page }) => {
    await page.goto(app('/login'));
    await page.getByTestId('kn-login-forgot-link').click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByTestId('kn-forgot-form')).toBeVisible();
    await page.getByTestId('kn-forgot-login-link').click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('an invalid email is not submitted', async ({ page }) => {
    await page.goto(app('/forgot-password'));
    await page.getByTestId('kn-forgot-email-input').fill('not-an-email');
    await page.getByTestId('kn-forgot-submit-button').click();
    await expect(page.getByTestId('kn-forgot-confirmation')).toHaveCount(0);
    await expect(page.getByTestId('kn-forgot-form')).toBeVisible();
  });

  test('the confirmation is identical for a known and an unknown email', async ({
    page,
    newUser,
  }) => {
    const { user } = await newUser();
    const texts: string[] = [];
    for (const email of [user.email, `${uniq('nobody')}@example.test`]) {
      await page.goto(app('/forgot-password'));
      await page.getByTestId('kn-forgot-email-input').fill(email);
      await page.getByTestId('kn-forgot-submit-button').click();
      const confirmation = page.getByTestId('kn-forgot-confirmation');
      await expect(confirmation).toBeVisible();
      await expect(page.getByTestId('kn-forgot-email-input')).toHaveCount(0);
      texts.push((await confirmation.innerText()).trim());
    }
    expect(texts[0]).toBe(texts[1]);
    expect(texts[0]).toContain('If an account matches this address');
  });

  test('a reset link without token asks for a new one', async ({ page }) => {
    await page.goto(app('/reset-password'));
    await expect(page.getByTestId('kn-reset-missing-token')).toBeVisible();
    await page.getByTestId('kn-reset-request-link').click();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });

  test('an invalid token shows a translated error', async ({ page }) => {
    await page.goto(app('/reset-password?token=not-a-real-token'));
    await page.getByTestId('kn-reset-password-input').fill('A-valid-password-123');
    await page.getByTestId('kn-reset-confirm-input').fill('A-valid-password-123');
    await page.getByTestId('kn-reset-submit-button').click();
    await expect(page.getByTestId('kn-reset-invalid')).toContainText(
      'This reset link is invalid, expired or already used',
    );
    await expect(page).toHaveURL(/\/reset-password/);

    await page.getByTestId('kn-preferences-language-fr-button').click();
    await expect(page.getByTestId('kn-reset-invalid')).toContainText(
      'Ce lien de réinitialisation est invalide',
    );
  });

  test('the token leaves the address bar without a history entry and no later Referer', async ({
    page,
  }) => {
    const token = 'e2e-token-not-to-leak';
    await page.goto(app('/login'));
    await page.goto(app(`/reset-password?token=${token}`));
    await expect(page.getByTestId('kn-reset-password-input')).toBeVisible();
    await expect(page).toHaveURL(/\/reset-password$/);

    // Chromium knows the Referer when the request starts; allHeaders() would wait for requests the reload cancels.
    const referers: (string | undefined)[] = [];
    const record = (request: Request) => referers.push(request.headers()['referer']);
    page.on('request', record);
    const confirm = page.waitForRequest('**/api/v1/auth/password-reset/confirm');
    await page.getByTestId('kn-reset-password-input').fill('A-valid-password-123');
    await page.getByTestId('kn-reset-confirm-input').fill('A-valid-password-123');
    await page.getByTestId('kn-reset-submit-button').click();
    expect((await confirm).postDataJSON()).toMatchObject({ token });
    await expect(page.getByTestId('kn-reset-invalid')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('kn-reset-missing-token')).toBeVisible();

    page.off('request', record);
    expect(referers.filter(Boolean).length).toBeGreaterThan(0);
    expect(referers.filter((referer) => referer?.includes(token))).toEqual([]);

    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('mismatching passwords are rejected before any request', async ({ page }) => {
    let requested = false;
    await page.route('**/api/v1/auth/password-reset/confirm', async (route) => {
      requested = true;
      await route.continue();
    });
    await page.goto(app('/reset-password?token=whatever'));
    await page.getByTestId('kn-reset-password-input').fill('A-valid-password-123');
    await page.getByTestId('kn-reset-confirm-input').fill('Another-password-456');
    await page.getByTestId('kn-reset-submit-button').click();
    await expect(page.getByTestId('kn-reset-form')).toContainText('The passwords do not match');
    expect(requested).toBe(false);
  });
});
