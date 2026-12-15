// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { app, expect, test } from './fixtures';

/*
 * Opt-in: needs the Keycloak test bed (docker/compose.sso.yml) and a second Kanop instance started
 * with SPRING_CONFIG_IMPORT=file:docker/keycloak/sso-test.yml and KANOP_SSO_AUTO_PROVISION=true (the tests
 * provision their accounts). Run with:
 *   KANOP_E2E_SSO=1 KANOP_E2E_SSO_BASE_URL=http://localhost:8080 KANOP_KC_USER_PASSWORD=... npm run e2e -- sso
 * The default run skips every test of this file.
 */
const enabled = process.env['KANOP_E2E_SSO'] === '1';
// With a trailing '/', so that an instance under a sub-path (http://localhost:8080/kanop) works too.
const baseURL = `${(process.env['KANOP_E2E_SSO_BASE_URL'] ?? 'http://localhost:8080').replace(/\/+$/, '')}/`;
const password = process.env['KANOP_KC_USER_PASSWORD'] ?? '';

test.describe('single sign-on against Keycloak', () => {
  test.skip(!enabled, 'set KANOP_E2E_SSO=1 to run the Keycloak scenarios');
  test.skip(enabled && !password, 'KANOP_KC_USER_PASSWORD is required');
  test.use({ baseURL });

  async function keycloakLogin(page: Page, username: string) {
    await page.locator('#username').fill(username);
    await page.locator('#password').fill(password);
    await page.locator('#kc-login').click();
  }

  async function currentUsername(page: Page): Promise<string> {
    const response = await page.request.get(app('/api/v1/me'));
    expect(response.ok()).toBe(true);
    return ((await response.json()) as { username: string }).username;
  }

  for (const [provider, username] of [
    ['keycloak', 'sso.alice'],
    ['keycloak-saml', 'sso.bob'],
  ] as const) {
    test(`${provider} login provisions the account and signs in`, async ({ page }) => {
      await page.goto(app('/login'));
      await page.getByTestId(`kn-login-sso-button-${provider}`).click();
      await keycloakLogin(page, username);
      await expect(page).toHaveURL(/\/projects$/);
      expect(await currentUsername(page)).toContain(username.split('.')[1]);

      await page.getByTestId('kn-shell-user-menu-button').click();
      await page.getByTestId('kn-shell-settings-button').click();
      await page.getByTestId('kn-settings-nav-security').click();
      await expect(page.getByTestId('kn-linked-accounts-list')).toBeVisible();
      await expect(page.getByTestId('kn-linked-accounts-provider')).toHaveCount(1);
    });
  }
});
