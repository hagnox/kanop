// SPDX-License-Identifier: AGPL-3.0-only
import { APIRequestContext, APIResponse, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Api, app, createToken, dialog, expect, openAs, test, uniq } from './fixtures';

/** The server's tools as the backend suite generated them. */
const CATALOGUE: { name: string }[] = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'backend', 'src', 'test', 'resources', 'mcp-tools.json'),
    'utf8',
  ),
);

interface RpcResult {
  result?: { tools?: { name: string }[]; isError?: boolean; content?: { text: string }[] };
}

function mcp(request: APIRequestContext, token: string, method: string, params?: unknown) {
  return request.post(app('/mcp'), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    },
    data: { jsonrpc: '2.0', id: 1, method, params },
  });
}

async function rpc(response: APIResponse): Promise<RpcResult> {
  expect(response.status()).toBe(200);
  return (await response.json()) as RpcResult;
}

async function tokenPage(page: Page, api: Api) {
  await openAs(page, api, '/settings/tokens');
  await expect(page.getByTestId('kn-access-tokens-page')).toBeVisible();
}

test.describe('access tokens', () => {
  test('empty state offers to create a token', async ({ page, newUser }) => {
    const { api } = await newUser();
    await tokenPage(page, api);
    await expect(page.getByTestId('kn-access-tokens-empty')).toBeVisible();
    await expect(page.getByTestId('kn-access-tokens-list')).toHaveCount(0);
    await page.getByTestId('kn-access-tokens-create-button').click();
    await expect(page.getByTestId('kn-token-create-form')).toBeVisible();
  });

  test('a created token is shown once with its client configuration', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const { api } = await newUser();
    await tokenPage(page, api);
    const name = uniq('tok');
    const token = await createToken(page, { name, expiry: '7 days' });

    expect(token.split('.')).toHaveLength(3);
    await expect(page.getByTestId('kn-token-reveal-copy-token-button')).toBeFocused();
    await expect(page.getByTestId('kn-token-reveal-warning')).toBeInViewport();
    await expect(page.getByTestId('kn-token-reveal-value')).toBeInViewport();
    await expect(page.getByTestId('kn-token-reveal-warning')).toBeVisible();
    await expect(page.getByTestId('kn-token-reveal-copy-token-button')).toBeVisible();
    await expect(page.getByTestId('kn-token-reveal-copy-config-button')).toBeVisible();

    const config = JSON.parse(await page.getByTestId('kn-token-reveal-config').innerText()) as {
      mcpServers: { kanop: { url: string } };
    };
    expect(config.mcpServers.kanop.url).toBe(new URL(app('/mcp'), baseURL).href);

    const stored = await page.evaluate(
      (value) =>
        [localStorage, sessionStorage].some((store) =>
          Object.keys(store).some((key) => store.getItem(key)?.includes(value)),
        ),
      token,
    );
    expect(stored).toBe(false);

    await page.getByTestId('kn-token-reveal-dismiss-button').click();
    await expect(page.getByTestId('kn-token-reveal')).toHaveCount(0);

    const row = page.getByTestId('kn-access-tokens-list').locator('li').first();
    await expect(row.getByTestId('kn-access-tokens-name')).toHaveText(name);
    await expect(row.getByTestId('kn-access-tokens-status')).toHaveAttribute(
      'data-status',
      'active',
    );
    await expect(row.getByTestId('kn-access-tokens-scope')).toHaveText('MCP');
    await expect(row.getByTestId('kn-access-tokens-scope')).toHaveAttribute(
      'data-scope',
      'kanop.mcp',
    );

    await page.reload();
    await expect(page.getByTestId('kn-access-tokens-list')).toContainText(name);
    await expect(page.getByTestId('kn-token-reveal')).toHaveCount(0);
  });

  test('the token needs a name and at least one scope', async ({ page, newUser }) => {
    const { api } = await newUser();
    await tokenPage(page, api);
    await page.getByTestId('kn-access-tokens-create-button').click();
    const form = page.getByTestId('kn-token-create-form');
    await expect(page.getByTestId('kn-token-create-name-input')).toBeFocused();
    // Measured once the dialog has slid in.
    await expect(page.locator('tui-modal.tui-enter, tui-dialog.tui-enter')).toHaveCount(0);
    const top = (await form.boundingBox())!.y;
    await page.getByTestId('kn-token-create-submit-button').click();
    await expect(page.getByTestId('kn-token-create-name-error')).not.toBeEmpty();
    // The error grows the dialog downwards; the focus goes to the field to fix.
    await expect(page.getByTestId('kn-token-create-name-input')).toBeFocused();
    expect(Math.abs((await form.boundingBox())!.y - top)).toBeLessThan(1);
    await page.getByTestId('kn-token-create-name-input').fill(uniq('tok'));
    await page.getByTestId('kn-token-create-scope-mcp-checkbox').uncheck();
    await page.getByTestId('kn-token-create-submit-button').click();
    await expect(page.getByTestId('kn-token-create-scope-error')).not.toBeEmpty();
    await expect(page.getByTestId('kn-token-create-scope-mcp-checkbox')).toBeFocused();
    await expect(page.getByTestId('kn-token-reveal')).toHaveCount(0);
  });

  test('the token drives the MCP endpoint and is rejected once revoked', async ({
    page,
    newUser,
    playwright,
    baseURL,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await tokenPage(page, api);
    const token = await createToken(page, { name: uniq('tok') });
    await page.getByTestId('kn-token-reveal-dismiss-button').click();

    const anonymous = await playwright.request.newContext({ baseURL });
    try {
      const tools = await rpc(await mcp(anonymous, token, 'tools/list'));
      expect(tools.result?.tools?.map((tool) => tool.name).sort()).toEqual(
        CATALOGUE.map((tool) => tool.name),
      );

      const listed = await rpc(
        await mcp(anonymous, token, 'tools/call', { name: 'list_projects', arguments: {} }),
      );
      expect(listed.result?.isError).toBeFalsy();
      expect(listed.result!.content![0].text).toContain(project.pkey);

      const rest = await anonymous.get(app('/api/v1/me'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(rest.status()).toBe(401);

      const revoke = page.locator('[data-testid^="kn-access-tokens-revoke-button-"]');
      await revoke.click();
      await expect(dialog(page)).toContainText('Revoke token');
      await dialog(page).getByRole('button', { name: 'Revoke' }).click();
      await expect(page.getByTestId('kn-access-tokens-status')).toHaveAttribute(
        'data-status',
        'revoked',
      );
      await expect(revoke).toHaveCount(0);

      expect((await mcp(anonymous, token, 'tools/list')).status()).toBe(401);
    } finally {
      await anonymous.dispose();
    }
  });

  test('the REST API is reachable only with the kanop.api scope', async ({
    page,
    newUser,
    playwright,
    baseURL,
  }) => {
    const { api, user } = await newUser();
    await tokenPage(page, api);
    const token = await createToken(page, { name: uniq('tok'), api: true });

    const anonymous = await playwright.request.newContext({ baseURL });
    try {
      const me = await anonymous.get(app('/api/v1/me'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(me.status()).toBe(200);
      expect(((await me.json()) as { username: string }).username).toBe(user.username);

      const write = await anonymous.post(app('/api/v1/me/tokens'), {
        headers: { Authorization: `Bearer ${token}` },
        data: { name: uniq('tok'), expiresInDays: 7, scopes: ['kanop.mcp'] },
      });
      expect(write.status()).toBe(403);

      const email = await anonymous.put(app('/api/v1/me'), {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          email: `${uniq('mail')}@example.test`,
          firstName: user.firstName,
          lastName: user.lastName,
          currentPassword: user.password,
        },
      });
      expect(email.status()).toBe(403);
      const link = await anonymous.post(app('/api/v1/me/identities/link/any-provider'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(link.status()).toBe(403);
      expect((await api.get<{ email: string }>('/api/v1/me')).email).toBe(user.email);
      // A bearer call never turns into a session that would outlive the token.
      const cookies = (await anonymous.storageState()).cookies.map((cookie) => cookie.name);
      expect(cookies).not.toContain('JSESSIONID');
    } finally {
      await anonymous.dispose();
    }
  });

  test('a read-only token limited to one project shows its limits and is held to them', async ({
    page,
    newUser,
    playwright,
    baseURL,
  }) => {
    const { api } = await newUser();
    const kept = await api.createProject();
    const other = await api.createProject();
    await tokenPage(page, api);
    const name = uniq('tok');
    const token = await createToken(page, { name, readOnly: true, projectIds: [kept.id] });
    await page.getByTestId('kn-token-reveal-dismiss-button').click();

    const row = page.getByTestId('kn-access-tokens-list').locator('li').filter({ hasText: name });
    await expect(row.getByTestId('kn-access-tokens-limits')).toHaveText(`Read only · ${kept.pkey}`);
    await expect(row.getByTestId('kn-access-tokens-limits')).toHaveAttribute('data-level', 'READ');

    const anonymous = await playwright.request.newContext({ baseURL });
    const call = async (tool: string, args: Record<string, unknown>) => {
      const body = await rpc(
        await mcp(anonymous, token, 'tools/call', { name: tool, arguments: args }),
      );
      return {
        error: body.result?.isError === true,
        text: body.result!.content!.map((c) => c.text).join(' '),
      };
    };
    try {
      const listed = await call('list_projects', {});
      expect(listed.text).toContain(kept.pkey);
      expect(listed.text).not.toContain(other.pkey);
      expect((await call('get_project', { projectId: other.id })).text).toContain(
        'PROJECT_NOT_FOUND',
      );
      const write = await call('create_story', {
        projectId: kept.id,
        name: 'Refused',
        type: 'USER_STORY',
      });
      expect(write.error).toBe(true);
      expect(write.text).toContain('TOKEN_READ_ONLY');
    } finally {
      await anonymous.dispose();
    }
  });

  test('a project of another user stays invisible through a token', async ({
    page,
    newUser,
    playwright,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const { api } = await newUser();
    await tokenPage(page, api);
    const token = await createToken(page, { name: uniq('tok') });

    const anonymous = await playwright.request.newContext({ baseURL });
    try {
      const body = await rpc(
        await mcp(anonymous, token, 'tools/call', {
          name: 'get_project',
          arguments: { projectId: project.id },
        }),
      );
      expect(body.result?.isError).toBe(true);
      const text = body.result!.content!.map((c) => c.text).join('\n');
      expect(text.match(/PROJECT_NOT_FOUND/g)).toHaveLength(1);
    } finally {
      await anonymous.dispose();
    }
  });

  test('token rows are compact, with dates in a list and Revoke at the end', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await page.setViewportSize({ width: 1280, height: 800 });
    await tokenPage(page, api);
    const name = uniq('row');
    await createToken(page, { name });
    await expect(page.getByTestId('kn-token-reveal')).toContainText(`Token “${name}” created`);
    await page.getByTestId('kn-token-reveal-dismiss-button').click();

    const row = page.getByTestId('kn-access-tokens-list').locator('li').first();
    const revoke = row.locator('[data-testid^="kn-access-tokens-revoke-button-"]');
    await expect(row.locator('dl').locator('dt')).toHaveCount(4);
    const rowBox = (await row.boundingBox())!;
    const nameBox = (await row.getByTestId('kn-access-tokens-name').boundingBox())!;
    const statusBox = (await row.getByTestId('kn-access-tokens-status').boundingBox())!;
    const revokeBox = (await revoke.boundingBox())!;
    expect(rowBox.height).toBeLessThan(140);
    expect(
      Math.abs(nameBox.y + nameBox.height / 2 - (statusBox.y + statusBox.height / 2)),
    ).toBeLessThan(8);
    expect(nameBox.y - rowBox.y).toBeLessThan(40);
    expect(rowBox.x + rowBox.width - (revokeBox.x + revokeBox.width)).toBeLessThan(40);
    expect(revokeBox.width).toBeLessThan(rowBox.width / 3);

    const dateColor = await row
      .getByTestId('kn-access-tokens-created')
      .evaluate((el) => getComputedStyle(el).color);
    const nameColor = await row
      .getByTestId('kn-access-tokens-name')
      .evaluate((el) => getComputedStyle(el).color);
    expect(dateColor).toBe(nameColor);
  });

  test('New token sits on the title line and a cut name shows in full on hover', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await page.setViewportSize({ width: 768, height: 900 });
    await tokenPage(page, api);
    const heading = page.getByTestId('kn-page-header').locator('.heading');
    const create = page.getByTestId('kn-access-tokens-create-button');
    const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
    const headingBox = (await heading.boundingBox())!;
    expect(Math.abs(middle((await create.boundingBox())!) - middle(headingBox))).toBeLessThan(2);

    const name = uniq('a token whose name is much too long to fit on the row of a narrow window');
    await createToken(page, { name });
    await page.getByTestId('kn-token-reveal-dismiss-button').click();
    const shown = page.getByTestId('kn-access-tokens-name');
    expect(await shown.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await shown.hover();
    await expect(page.locator('tui-hint')).toHaveText(name);
  });

  test('the details of every token row line up in the same columns', async ({ page, newUser }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    await tokenPage(page, api);
    await createToken(page, { name: uniq('a token with a rather long name for its row') });
    await page.getByTestId('kn-token-reveal-dismiss-button').click();
    await createToken(page, { name: uniq('short'), readOnly: true, projectIds: [project.id] });
    await page.getByTestId('kn-token-reveal-dismiss-button').click();

    const rows = page.getByTestId('kn-access-tokens-list').locator('li');
    await expect(rows).toHaveCount(2);
    // Both rows are read in the same frame: after a resize the layout settles over a few frames.
    const columns = () =>
      rows.evaluateAll((items) =>
        items.map((item) =>
          [...item.querySelectorAll('dd')].map((dd) => Math.round(dd.getBoundingClientRect().x)),
        ),
      );
    for (const [width, perRow] of [
      [1280, 4],
      [768, 2],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const [first, second] = await columns();
          return { distinct: new Set(first).size, same: first.join() === second.join() };
        })
        .toEqual({ distinct: perRow, same: true });
    }
  });

  test('the name shows no error before the first submit, and a too long one says so', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await tokenPage(page, api);
    await page.getByTestId('kn-access-tokens-create-button').click();
    const name = page.getByTestId('kn-token-create-name-input');
    const field = page.locator('tui-textfield', { has: name });
    // Leaving the name for the picker touches it: that alone must not show an error.
    await page.getByTestId('kn-token-create-projects-input').click();
    await expect(field).not.toHaveAttribute('data-mode', /invalid/);
    await name.click();
    await expect(page.getByTestId('kn-token-create-name-error')).toBeEmpty();

    await name.fill('x'.repeat(101));
    await expect(name).toHaveValue('x'.repeat(101));
    await expect(page.getByTestId('kn-token-create-name-error')).toContainText('100');
    await expect(field).toHaveAttribute('data-mode', /invalid/);
  });
});
