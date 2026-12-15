// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { app, expect, openAs, test } from './fixtures';

const ASSISTANT = '/settings/admin/assistant';
const SETTINGS = '/api/v1/admin/assistant-settings';
const SECRET = 'sk-e2e-never-shown-0123456789';

async function choose(page: Page, testId: string, option: string) {
  await page.getByTestId(testId).locator('xpath=ancestor::tui-textfield[1]').click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

// The assistant settings are one row for the whole instance: these tests run one after the other.
test.describe.configure({ mode: 'serial' });

test.describe('Assistant administration', () => {
  test('a non-administrator gets no assistant settings and is sent to the settings', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const response = await api.send('GET', SETTINGS);
    expect(response.status()).toBe(403);

    await openAs(page, api, ASSISTANT);
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-assistant-page')).toHaveCount(0);
    await expect(page.getByTestId('kn-admin-nav-assistant')).toHaveCount(0);
  });

  test('an administrator configures, consents, turns on and tests the assistant; the key never comes back', async ({
    page,
    adminApi,
  }) => {
    const project = await adminApi.createProject({ name: `Assistant ${Date.now()}` });
    await adminApi.send('PUT', SETTINGS, {
      provider: 'OPENAI_COMPATIBLE',
      baseUrl: 'https://reset.example.com/v1',
      model: 'reset',
      apiKey: null,
      enabled: false,
      allowedProjectIds: [],
      usageCap: null,
      usageUnit: 'REQUESTS',
      usagePeriod: 'MONTH',
    });
    await adminApi.send('DELETE', `${SETTINGS}/api-key`);

    await openAs(page, adminApi, '/settings/admin/users');
    await page.getByTestId('kn-admin-nav-assistant').click();
    await expect(page).toHaveURL(/\/settings\/admin\/assistant$/);
    await expect(page).toHaveTitle(/^Assistant/);
    await expect(page.getByTestId('kn-admin-assistant-status')).toContainText(
      'The assistant is off',
    );

    await choose(page, 'kn-admin-assistant-provider-select', 'Anthropic');
    await page.getByTestId('kn-admin-assistant-base-url-input').fill('https://api.anthropic.com');
    await page.getByTestId('kn-admin-assistant-model-input').fill('model-e2e');
    await page.getByTestId('kn-admin-assistant-enabled-switch').check();
    await page.getByTestId('kn-admin-assistant-save-button').click();
    await expect(page.getByTestId('kn-admin-assistant-key-error')).toHaveText(
      'This provider needs an API key.',
    );
    await expect(page.getByTestId('kn-admin-assistant-consent-error')).toHaveText(
      'Give your consent to turn the assistant on.',
    );
    await expect(page.getByTestId('kn-admin-assistant-data-warning')).toContainText(
      'sent to https://api.anthropic.com',
    );

    await page.getByTestId('kn-admin-assistant-key-input').fill(SECRET);
    await page.getByTestId('kn-admin-assistant-consent-checkbox').check();
    await expect(page.getByTestId('kn-admin-assistant-consent-checkbox')).toBeChecked();
    await page
      .getByTestId('kn-admin-assistant-projects-input')
      .locator('xpath=ancestor::tui-textfield[1]')
      .click();
    await page.getByTestId(`kn-admin-assistant-projects-option-${project.id}`).click();
    await page.keyboard.press('Escape');
    await page.getByTestId('kn-admin-assistant-cap-input').fill('100');
    await choose(page, 'kn-admin-assistant-period-select', 'Day');
    await page.getByTestId('kn-admin-assistant-save-button').click();

    await expect(page.getByTestId('kn-admin-assistant-status')).toContainText(
      'The assistant is on',
    );
    await expect(page.getByTestId('kn-admin-assistant-key-saved')).toHaveText('Key saved');
    await expect(page.getByTestId('kn-admin-assistant-key-input')).toHaveCount(0);
    await expect(page.getByTestId('kn-admin-assistant-consent-given')).toContainText(
      'Consent given for https://api.anthropic.com by e2e.admin',
    );
    await expect(page.getByTestId('kn-admin-assistant-projects-hint')).toContainText(
      'Only these projects',
    );
    await expect(page.getByTestId('kn-assistant-usage-label')).toHaveText(
      '0 of 100 requests used today',
    );
    expect(await page.content()).not.toContain(SECRET);
    const saved = await adminApi.send('GET', SETTINGS);
    const body = await saved.text();
    expect(body).not.toContain(SECRET);
    expect(JSON.parse(body)).toMatchObject({
      apiKeyStored: true,
      enabled: true,
      allowedProjectIds: [project.id],
      usageCap: 100,
      usagePeriod: 'DAY',
    });

    await page.route(`**${SETTINGS}/test`, (route) =>
      route.fulfill({ json: { ok: true, outcome: 'OK', providerStatus: 200, providerCode: null } }),
    );
    await page.getByTestId('kn-assistant-test-button').click();
    await expect(page.getByTestId('kn-assistant-test-outcome')).toHaveText(
      'Connection works: the provider accepted the key and offers the model.',
    );
    await page.unroute(`**${SETTINGS}/test`);

    await page.reload();
    await expect(page.getByTestId('kn-admin-assistant-key-saved')).toBeVisible();
    await expect(page.getByTestId('kn-admin-assistant-key-input')).toHaveCount(0);
    expect(await page.content()).not.toContain(SECRET);

    await page.getByTestId('kn-admin-assistant-key-replace-button').click();
    await expect(page.getByTestId('kn-admin-assistant-key-input')).toHaveValue('');
    await expect(page.getByTestId('kn-assistant-test-blocked')).toHaveText(
      'Tests the saved settings: save your changes first.',
    );
    await page.getByTestId('kn-admin-assistant-key-keep-button').click();
    await expect(page.getByTestId('kn-admin-assistant-key-saved')).toBeVisible();
  });

  test('another host asks for the consent again and warns that the key goes', async ({
    page,
    adminApi,
  }) => {
    await openAs(page, adminApi, ASSISTANT);
    await expect(page.getByTestId('kn-admin-assistant-key-saved')).toBeVisible();
    await page.getByTestId('kn-admin-assistant-base-url-input').fill('https://proxy.example.com');
    await expect(page.getByTestId('kn-admin-assistant-key-will-delete')).toBeVisible();
    await expect(page.getByTestId('kn-admin-assistant-consent-given')).toHaveCount(0);
    await expect(page.getByTestId('kn-admin-assistant-data-warning')).toContainText(
      'sent to https://proxy.example.com',
    );
    await expect(page.getByTestId('kn-admin-assistant-consent-checkbox')).not.toBeChecked();

    await page.getByTestId('kn-admin-nav-users').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page).toHaveURL(/\/settings\/admin\/assistant$/);
  });

  test('a failed connection test shows the reason beside the button', async ({
    page,
    adminApi,
  }) => {
    await adminApi.send('PUT', SETTINGS, {
      provider: 'OLLAMA',
      baseUrl: 'http://127.0.0.1:9',
      model: 'llama',
      apiKey: null,
      enabled: false,
      allowedProjectIds: [],
      usageCap: null,
      usageUnit: 'REQUESTS',
      usagePeriod: 'MONTH',
    });
    await page.goto(app('/'));
    await openAs(page, adminApi, ASSISTANT);
    await expect(page.getByTestId('kn-admin-assistant-key-input')).toBeVisible();
    await page.getByTestId('kn-assistant-test-button').click();
    const outcome = page.getByTestId('kn-assistant-test-outcome');
    await expect(outcome).toHaveAttribute('data-ok', 'false');
    await expect(outcome).not.toBeEmpty();
  });
});
