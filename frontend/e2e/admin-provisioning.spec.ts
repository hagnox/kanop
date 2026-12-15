// SPDX-License-Identifier: AGPL-3.0-only
import { APIRequestContext } from '@playwright/test';
import { app, createToken, expect, openAs, test, uniq } from './fixtures';

const PROVISIONING = '/settings/admin/provisioning';
const SCIM_JSON = 'application/scim+json';

function scim(request: APIRequestContext, token: string) {
  const headers = { Authorization: `Bearer ${token}`, Accept: SCIM_JSON };
  return {
    get: (path: string) => request.get(app(path), { headers }),
    post: (path: string, data: unknown) =>
      request.post(app(path), {
        headers: { ...headers, 'Content-Type': SCIM_JSON },
        data: JSON.stringify(data),
      }),
  };
}

test.describe('Provisioning administration', () => {
  test('a non-administrator neither reaches the page nor gets the provisioning scope', async ({
    page,
    request,
    newUser,
  }) => {
    const { api } = await newUser();
    const anonymous = await request.get(app('/scim/v2/Users'), { headers: { Accept: SCIM_JSON } });
    expect(anonymous.status()).toBe(401);
    expect((await anonymous.json()).schemas).toEqual([
      'urn:ietf:params:scim:api:messages:2.0:Error',
    ]);

    await openAs(page, api, PROVISIONING);
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-provisioning-page')).toHaveCount(0);

    await page.goto(app('/settings/tokens'));
    await page.getByTestId('kn-access-tokens-create-button').click();
    await expect(page.getByTestId('kn-token-create-scope-api-checkbox')).toBeVisible();
    await expect(page.getByTestId('kn-token-create-scope-scim-checkbox')).toHaveCount(0);
  });

  test('an administrator opens the Provisioning tab: SCIM address and token steps', async ({
    page,
    adminApi,
  }) => {
    await openAs(page, adminApi, '/settings/admin/users');
    await page.getByTestId('kn-admin-nav-provisioning').click();
    await expect(page).toHaveURL(/\/settings\/admin\/provisioning$/);
    await expect(page.getByTestId('kn-admin-nav-provisioning')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page).toHaveTitle(/^Provisioning/);

    const origin = new URL(page.url()).origin;
    await expect(page.getByTestId('kn-admin-provisioning-url')).toHaveText(
      new RegExp(`^${origin}(/[^/]+)*/scim/v2$`),
    );
    await expect(page.getByTestId('kn-admin-provisioning-resources')).toHaveText(
      'Users, Groups (teams)',
    );
    await expect(page.getByTestId('kn-admin-provisioning-mapping')).toContainText('mailNickname');

    await page.reload();
    await expect(page.getByTestId('kn-admin-provisioning-url')).toBeVisible();
  });

  test('a SCIM token made from the page provisions an account', async ({
    page,
    request,
    adminApi,
  }) => {
    await openAs(page, adminApi, PROVISIONING);
    await page.getByTestId('kn-admin-provisioning-tokens-link').click();
    await expect(page).toHaveURL(/\/settings\/tokens$/);
    const token = await createToken(page, { name: uniq('scim'), scimOnly: true });
    const client = scim(request, token);

    const userName = uniq('scim');
    const created = await client.post('/scim/v2/Users', {
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
      userName,
      externalId: `ext-${userName}`,
      name: { givenName: 'Grace', familyName: 'Hopper' },
      emails: [{ value: `${userName}@example.test`, type: 'work', primary: true }],
      active: true,
    });
    expect(created.status()).toBe(201);
    const id = (await created.json()).id as string;

    const found = await client.get(`/scim/v2/Users?filter=externalId eq "ext-${userName}"`);
    expect(found.status()).toBe(200);
    const list = await found.json();
    expect(list.totalResults).toBe(1);
    expect(list.Resources[0].id).toBe(id);

    await page.goto(app('/settings/admin/users'));
    await page.getByTestId('kn-admin-users-search-input').fill(userName);
    await expect(page.getByText(`${userName}@example.test`)).toBeVisible();
  });
});
