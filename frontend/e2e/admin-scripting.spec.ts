// SPDX-License-Identifier: AGPL-3.0-only
import { Api, expect, openAs, test, app } from './fixtures';

async function scriptingEnabled(adminApi: Api): Promise<boolean> {
  const response = await adminApi.send('GET', '/api/v1/admin/scripting/status');
  return response.ok() && ((await response.json()) as { enabled: boolean }).enabled;
}

test.describe('Scripting administration', () => {
  test('a non-administrator has no instance settings and is sent to the settings', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/settings');
    await expect(page.getByTestId('kn-settings-nav-tokens')).toBeVisible();
    await expect(page.getByTestId('kn-account-sidebar-instance')).toHaveCount(0);

    await page.goto(app('/settings/admin/scripting'));
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-scripting-page')).toHaveCount(0);
  });

  test('the scripting admin API is refused to a non-administrator', async ({ newUser }) => {
    const { api } = await newUser();
    const response = await api.send('GET', '/api/v1/admin/scripting/status');
    expect(response.status()).toBe(403);
  });

  test('without scripting there is no Scripts tab and its addresses open the first instance page', async ({
    page,
    adminApi,
  }) => {
    test.skip(await scriptingEnabled(adminApi), 'scripting is enabled on this backend');
    await openAs(page, adminApi, '/projects');
    await page.getByTestId('kn-shell-user-menu-button').click();
    await page.getByTestId('kn-shell-settings-button').click();
    await page.getByTestId('kn-admin-nav-users').click();
    await expect(page).toHaveURL(/\/settings\/admin\/users$/);
    await expect(page.getByTestId('kn-admin-users-page')).toBeVisible();
    await expect(page.locator('[data-testid^="kn-admin-nav-"]')).toHaveText([
      'Access',
      'Users',
      'Branding',
      'Tags',
      'Audit log',
      'Provisioning',
      'Assistant',
    ]);

    for (const address of ['/settings/admin/scripting', '/admin/scripting']) {
      await page.goto(app(address));
      await expect(page).toHaveURL(/\/settings\/admin\/access$/);
      await expect(page.getByTestId('kn-admin-access-page')).toBeVisible();
      await expect(page.getByTestId('kn-admin-scripting-page')).toHaveCount(0);
    }
  });

  test('an administrator opens Scripts, sees the engine and files, reloads and browses the tabs', async ({
    page,
    adminApi,
  }) => {
    test.skip(!(await scriptingEnabled(adminApi)), 'scripting is disabled on this backend');
    await openAs(page, adminApi, '/settings/admin');
    await expect(page).toHaveURL(/\/settings\/admin\/users$/);
    await expect(page.locator('[data-testid^="kn-admin-nav-"]')).toHaveText([
      'Access',
      'Users',
      'Branding',
      'Tags',
      'Audit log',
      'Provisioning',
      'Assistant',
      'Scripting',
    ]);
    await page.getByTestId('kn-admin-nav-scripting').click();
    await expect(page).toHaveURL(/\/settings\/admin\/scripting$/);
    await expect(page.getByTestId('kn-admin-scripting-engine-mode')).toBeVisible();
    await expect(
      page.getByTestId('kn-scripting-files-table').locator('tbody tr').first(),
    ).toBeVisible();
    await page.getByTestId('kn-admin-scripting-reload-button').click();
    await expect(page.getByText('Configuration reloaded')).toBeVisible();

    await page.getByTestId('kn-admin-scripting-tab-runs').click();
    await expect(
      page.getByTestId('kn-scripting-runs-table').or(page.getByTestId('kn-scripting-runs-empty')),
    ).toBeVisible();
    await page.getByTestId('kn-admin-scripting-tab-jobs').click();
    await expect(
      page.getByTestId('kn-scripting-jobs-table').or(page.getByTestId('kn-scripting-jobs-empty')),
    ).toBeVisible();
    await page.getByTestId('kn-admin-scripting-tab-mappings').click();
    await expect(
      page
        .getByTestId('kn-scripting-mappings-table')
        .or(page.getByTestId('kn-scripting-mappings-empty')),
    ).toBeVisible();
  });
});
