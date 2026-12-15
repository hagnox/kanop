// SPDX-License-Identifier: AGPL-3.0-only
import { Page, Route } from '@playwright/test';
import { expect, openAs, test } from './fixtures';

const ACCESS = '/settings/admin/access';
const ADMIN_API = '/api/v1/admin/programmatic-access';
const STATE_API = '/api/v1/me/tokens/access';

interface Switches {
  personalTokensEnabled: boolean;
  personalTokensLockedBy: string | null;
  mcpEnabled: boolean;
  mcpLockedBy: string | null;
  activePersonalTokens: number;
  activeMcpTokens: number;
}

/**
 * The switches are instance wide and other specs on the same server use bearer tokens and MCP at the
 * same time, so these tests answer the switch calls in the browser instead of turning access off.
 */
async function fakeSwitches(page: Page, initial: Partial<Switches> = {}): Promise<Switches[]> {
  let state: Switches = {
    personalTokensEnabled: true,
    personalTokensLockedBy: null,
    mcpEnabled: true,
    mcpLockedBy: null,
    activePersonalTokens: 3,
    activeMcpTokens: 1,
    ...initial,
  };
  const sent: Switches[] = [];
  await page.route(`**${ADMIN_API}`, async (route: Route) => {
    if (route.request().method() === 'PUT') {
      state = { ...state, ...route.request().postDataJSON() };
      sent.push(state);
    }
    await route.fulfill({ json: state });
  });
  return sent;
}

test.describe('Access administration', () => {
  test('a non-administrator sees no Access entry and the address sends them away', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    expect((await api.send('GET', ADMIN_API)).status()).toBe(403);
    const state = await api.send('GET', STATE_API);
    expect(state.status()).toBe(200);
    expect(await state.json()).toEqual({ personalTokensEnabled: true, mcpEnabled: true });

    await openAs(page, api, ACCESS);
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-access-page')).toHaveCount(0);
    await expect(page.getByTestId('kn-admin-nav-access')).toHaveCount(0);
  });

  test('an administrator turns personal tokens off after a confirmation, then on again at once', async ({
    page,
    adminApi,
  }) => {
    const sent = await fakeSwitches(page);
    await openAs(page, adminApi, '/settings/admin/users');
    await page.getByTestId('kn-admin-nav-access').click();
    await expect(page).toHaveURL(/\/settings\/admin\/access$/);
    await expect(page).toHaveTitle(/^Access/);

    const tokens = page.getByTestId('kn-admin-access-personalTokens-switch');
    await expect(tokens).toBeChecked();
    await tokens.click();
    const confirm = page.getByRole('dialog');
    await expect(confirm).toContainText(
      'Active tokens that stop working at once, for the REST API, the command line and MCP: 3.',
    );
    await confirm.getByRole('button', { name: 'Turn off' }).click();
    await expect(page.getByText('Personal access tokens are off.')).toBeVisible();
    await expect(tokens).not.toBeChecked();
    expect(sent.at(-1)).toMatchObject({ personalTokensEnabled: false, mcpEnabled: true });

    await tokens.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(tokens).toBeChecked();
    expect(sent.at(-1)).toMatchObject({ personalTokensEnabled: true, mcpEnabled: true });
  });

  test('a switch forced off by the configuration is locked and names the property', async ({
    page,
    adminApi,
  }) => {
    await fakeSwitches(page, {
      mcpEnabled: false,
      mcpLockedBy: 'kanop.programmatic-access.force-mcp-off',
    });
    await openAs(page, adminApi, ACCESS);
    await expect(page.getByTestId('kn-admin-access-mcp-switch')).toBeDisabled();
    await expect(page.getByTestId('kn-admin-access-mcp-locked')).toContainText(
      'kanop.programmatic-access.force-mcp-off',
    );
    await expect(page.getByTestId('kn-admin-access-personalTokens-switch')).toBeEnabled();
  });

  test('the tokens page says when the administrator turned tokens off', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await api.send('POST', '/api/v1/me/tokens', { name: 'laptop', scopes: ['kanop.api'] });
    await page.route(`**${STATE_API}`, (route) =>
      route.fulfill({ json: { personalTokensEnabled: false, mcpEnabled: true } }),
    );
    await openAs(page, api, '/settings/tokens');
    await expect(page.getByTestId('kn-access-tokens-off')).toBeVisible();
    await expect(page.getByTestId('kn-access-tokens-create-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-access-tokens-status')).toHaveAttribute(
      'data-status',
      'suspended',
    );
    await expect(page.getByRole('button', { name: 'Revoke' })).toBeVisible();
  });
});
