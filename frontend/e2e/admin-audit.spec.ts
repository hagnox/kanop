// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { app, expect, openAs, test } from './fixtures';

const AUDIT = '/settings/admin/audit';

const EVENTS = [
  {
    id: 2,
    occurredAt: '2027-04-15T08:31:00Z',
    actorId: 3,
    actorName: 'alice',
    action: 'TOKEN_CREATED',
    outcome: 'SUCCESS',
    targetType: 'TOKEN',
    targetId: 9,
    targetLabel: 'laptop',
    detail: 'scopes: kanop.api, 30 days',
    ipAddress: '203.0.113.7',
  },
  {
    id: 1,
    occurredAt: '2027-04-15T08:30:00Z',
    actorId: null,
    actorName: 'alice',
    action: 'SIGN_IN',
    outcome: 'FAILURE',
    targetType: null,
    targetId: null,
    targetLabel: null,
    detail: 'password: BAD_CREDENTIALS',
    ipAddress: '203.0.113.7',
  },
];

// The events come from the test, so the rows are known whatever the other specs did; it also records the
// filters each request carried.
async function answerEvents(page: Page): Promise<URLSearchParams[]> {
  const queries: URLSearchParams[] = [];
  await page.route('**/api/v1/admin/audit-events?**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    queries.push(query);
    const items = EVENTS.filter(
      (event) => !query.get('action') || event.action === query.get('action'),
    );
    return route.fulfill({ json: { items, total: items.length } });
  });
  return queries;
}

// The retention answers come from the test too; the PUT bodies are recorded.
async function answerSettings(page: Page): Promise<unknown[]> {
  const saved: unknown[] = [];
  await page.route('**/api/v1/admin/audit-settings', (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as unknown;
      saved.push(body);
      return route.fulfill({ json: body });
    }
    return route.fulfill({ json: { retentionDays: 365 } });
  });
  return saved;
}

test.describe('Audit log administration', () => {
  test('a non-administrator is refused the audit log and sent to the settings', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    expect((await api.send('GET', '/api/v1/admin/audit-events')).status()).toBe(403);

    await openAs(page, api, AUDIT);
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-audit-page')).toHaveCount(0);
  });

  test('an administrator opens the tab from the settings and reads the events the server recorded', async ({
    page,
    adminApi,
  }) => {
    for (const path of [
      '/api/v1/admin/audit-events',
      '/api/v1/admin/audit-events/export?format=CSV',
      '/api/v1/admin/audit-settings',
    ]) {
      expect((await adminApi.send('GET', path)).status()).toBe(200);
    }

    await openAs(page, adminApi, '/settings/admin/users');
    await page.getByTestId('kn-admin-nav-audit').click();
    await expect(page).toHaveURL(/\/settings\/admin\/audit$/);
    await expect(page).toHaveTitle(/^Audit log/);
    await expect(page.getByTestId('kn-admin-audit-table')).toBeVisible();
    await expect(page.getByTestId('kn-admin-audit-export-button')).toBeVisible();
    await expect(page.getByTestId('kn-audit-retention')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('kn-admin-nav-audit')).toHaveAttribute('aria-current', 'page');
  });

  test('lists the events and filters them by action and actor', async ({ page, adminApi }) => {
    const queries = await answerEvents(page);
    await answerSettings(page);
    await openAs(page, adminApi, AUDIT);
    await expect(page.getByTestId('kn-admin-audit-row-2')).toContainText('Token created');
    await expect(page.getByTestId('kn-admin-audit-row-2')).toContainText('laptop');
    const failed = page.getByTestId('kn-admin-audit-row-1');
    await expect(failed.getByTestId('kn-admin-audit-outcome')).toHaveText('Failure');
    await expect(failed).toContainText('203.0.113.7');

    await page.getByTestId('kn-admin-audit-action-filter').click();
    await page.getByRole('option', { name: 'Sign-in' }).click();
    await expect(page.getByTestId('kn-admin-audit-row-2')).toHaveCount(0);
    await expect(page.getByTestId('kn-admin-audit-row-1')).toBeVisible();
    expect(queries.at(-1)?.get('action')).toBe('SIGN_IN');

    await page.getByTestId('kn-admin-audit-actor-input').fill('alice');
    await expect.poll(() => queries.at(-1)?.get('actor')).toBe('alice');
    expect(queries.at(-1)?.get('page')).toBe('0');
  });

  test('exports the filtered events as a file', async ({ page, adminApi, baseURL }) => {
    await answerEvents(page);
    await answerSettings(page);
    await openAs(page, adminApi, AUDIT);
    await page.getByTestId('kn-admin-audit-action-filter').click();
    await page.getByRole('option', { name: 'Sign-in' }).click();
    await expect(page.getByTestId('kn-admin-audit-row-2')).toHaveCount(0);

    await page.getByTestId('kn-admin-audit-export-button').click();
    await expect(page.getByTestId('kn-admin-audit-export-JSON')).toBeVisible();
    // A download is not routed by the page: the address is checked, the file itself by the API tests.
    const download = page.waitForEvent('download');
    await page.getByTestId('kn-admin-audit-export-CSV').click();
    const url = new URL((await download).url());
    expect(url.pathname).toBe(new URL(app('/api/v1/admin/audit-events/export'), baseURL).pathname);
    expect(url.searchParams.get('format')).toBe('CSV');
    expect(url.searchParams.get('action')).toBe('SIGN_IN');
  });

  test('changes how long the events are kept', async ({ page, adminApi }) => {
    await answerEvents(page);
    const saved = await answerSettings(page);
    await openAs(page, adminApi, AUDIT);
    const input = page.getByTestId('kn-audit-retention-input');
    await expect(input).toHaveValue('365');
    const save = page.getByTestId('kn-audit-retention-save-button');
    await expect(save).toBeDisabled();
    await input.fill('20');
    await expect(save).toBeDisabled();
    await input.fill('90');
    await save.click();
    await expect(page.getByText('Retention saved')).toBeVisible();
    expect(saved).toEqual([{ retentionDays: 90 }]);
    await expect(save).toBeDisabled();
  });
});
