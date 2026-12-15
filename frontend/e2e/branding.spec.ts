// SPDX-License-Identifier: AGPL-3.0-only
import { Locator, Page } from '@playwright/test';
import { derivePalette } from '../src/app/core/branding/brand-palette';
import { FOLDER_BRANDING } from './branding-folder';
import { PNG, expect, openAs, test, useBrandedServer, app } from './fixtures';

// The main e2e server has no branding folder: the branded states are answered by the test through the same
// endpoints, page by page, so no other spec sees them. The last describe runs on the server with a folder.

const BRANDING = '/settings/admin/branding';
const COLOR = '#0a7d4f';
const LOGO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32" width="120" height="32">' +
    '<rect width="32" height="32" rx="6" fill="#0a7d4f"/>' +
    '<text x="40" y="22" font-size="16" fill="#ffffff">Globex</text></svg>',
);
const MESSAGE = 'Sign in with your Globex account.\nHelp: https://help.example/login';

const asset = (base: string, kind: string, mediaType: string) => ({
  url: `${base}${kind}?v=e2e`,
  version: 'e2e',
  mediaType,
});

const branded = (base = '/api/v1/branding/assets/') => ({
  productName: 'Globex Corp',
  brandColor: COLOR,
  loginMessage: MESSAGE,
  logoDark: asset(base, 'logo-dark', 'image/svg+xml'),
  logoLight: null,
  favicon: asset(base, 'favicon', 'image/png'),
});

const fromFile = (file: string) => ({ source: 'FILE', file, error: null });

async function answerFiles(page: Page, pattern: string) {
  await page.route(pattern, (route) =>
    route.request().url().includes('favicon')
      ? route.fulfill({ contentType: 'image/png', body: PNG })
      : route.fulfill({ contentType: 'image/svg+xml', body: LOGO }),
  );
}

/** The public read of a folder, and its files. */
async function answerBranding(page: Page) {
  await page.route('**/api/v1/branding', (route) => route.fulfill({ json: branded() }));
  await answerFiles(page, '**/api/v1/branding/assets/*');
}

async function answerSetup(page: Page, patch: Record<string, unknown> = {}) {
  await page.route('**/api/v1/admin/branding', (route) =>
    route.fulfill({
      json: {
        folder: '/etc/kanop/branding',
        folderError: null,
        branding: branded('/api/v1/admin/branding/assets/'),
        items: {
          productName: fromFile('branding.json'),
          brandColor: fromFile('branding.json'),
          loginMessage: fromFile('branding.json'),
          logoDark: fromFile('logo-dark.svg'),
          logoLight: { source: 'DEFAULT', file: null, error: null },
          favicon: fromFile('favicon.png'),
        },
        ignoredKeys: [],
        ...patch,
      },
    }),
  );
  await answerFiles(page, '**/api/v1/admin/branding/assets/*');
}

const cssVariable = (page: Page, name: string, selector = 'html') =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (element, variable) => getComputedStyle(element).getPropertyValue(variable).trim(),
      name,
    );

const favicon = (page: Page) =>
  page.locator('link[rel="icon"]').evaluate((link) => link.getAttribute('href'));

test.describe('organisation branding', () => {
  test('a non-administrator reads no set-up, cannot write the branding and is sent to the settings', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    expect((await api.send('GET', '/api/v1/admin/branding')).status()).toBe(403);
    const write = await api.send('PUT', '/api/v1/admin/branding', { productName: 'Phish' });
    expect(write.status()).toBe(405);
    await openAs(page, api, BRANDING);
    await expect(page).toHaveURL(/\/settings\/display$/);
    await expect(page.getByTestId('kn-admin-branding-page')).toHaveCount(0);
  });

  test('an administrator opens Branding from the tabs: no folder, read only', async ({
    page,
    adminApi,
  }) => {
    for (const [method, path] of [
      ['PUT', '/api/v1/admin/branding'],
      ['DELETE', '/api/v1/admin/branding'],
      ['PUT', '/api/v1/admin/branding/assets/logo-dark'],
      ['DELETE', '/api/v1/admin/branding/assets/logo-dark'],
    ] as const) {
      expect((await adminApi.send(method, path, { productName: 'Hacked' })).status()).toBe(405);
    }

    await openAs(page, adminApi, '/settings');
    await page.getByTestId('kn-admin-nav-users').click();
    await page.getByTestId('kn-admin-nav-branding').click();
    await expect(page).toHaveURL(/\/settings\/admin\/branding$/);
    await expect(page.getByTestId('kn-admin-nav-branding')).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle('Branding · Kanop');
    await expect(page.getByTestId('kn-admin-branding-folder-notice')).toContainText(
      'No branding folder is set',
    );
    await expect(page.getByTestId('kn-admin-branding-item-productName-source')).toHaveText(
      'Kanop default',
    );
    await expect(page.getByTestId('kn-admin-branding-setup')).toContainText('KANOP_BRANDING_DIR');
    await expect(page.getByTestId('kn-admin-branding-page').locator('input, textarea')).toHaveCount(
      0,
    );
    await expect(page.getByTestId('kn-branding-swatches-none')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('kn-admin-branding-folder-notice')).toContainText(
      'No branding folder is set',
    );
    await expect(page.getByTestId('kn-admin-nav-branding')).toHaveAttribute('aria-current', 'page');
  });

  test('the folder branding applies before and after signing in', async ({ page, adminApi }) => {
    const palette = derivePalette(COLOR)!;
    await answerBranding(page);

    await page.goto(app('/login'));
    await expect(page).toHaveTitle('Sign in · Globex Corp');
    await expect(page.getByTestId('kn-login-brand-welcome')).toHaveText(
      'Welcome back to Globex Corp',
    );
    const message = page.getByTestId('kn-login-brand-message');
    await expect(message).toHaveText(MESSAGE);
    await expect(message.locator('a')).toHaveCount(0);
    // No light logo: the light theme falls back to the dark one.
    await expect(page.getByTestId('kn-login-brand-logo').locator('img')).toHaveAttribute(
      'src',
      /^\.\/api\/v1\/branding\/assets\/logo-dark\?v=/,
    );
    expect(await favicon(page)).toMatch(/^\.\/api\/v1\/branding\/assets\/favicon\?v=/);
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('kn-login-submit-button')).toHaveCSS(
      'background-color',
      'rgb(10, 125, 79)',
    );

    await openAs(page, adminApi, '/projects');
    await expect(page).toHaveTitle(/· Globex Corp$/);
    await expect(page.getByTestId('kn-shell-logo')).toHaveAttribute('aria-label', 'Globex Corp');
    const headerLogo = page.getByTestId('kn-shell-logo').getByTestId('kn-app-logo-image');
    await expect
      .poll(() => headerLogo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBeGreaterThan(0);
    expect(await cssVariable(page, '--kn-accent')).toBe(COLOR);
    expect(await cssVariable(page, '--kn-accent-text', '[tuiNavigationHeader]')).toBe(
      palette.textOnDark.color,
    );
  });

  test('hints and messages that name the product take the brand name', async ({
    page,
    newUser,
  }) => {
    await answerBranding(page);

    await page.goto(app('/login?error=sso_not_linked'));
    await expect(
      page.getByText('No Globex Corp account is linked to this identity').first(),
    ).toBeVisible();

    const { api } = await newUser();
    await openAs(page, api, '/settings/display');
    const preferences = page.getByTestId('kn-profile-preferences-page');
    await expect(preferences).toContainText('Theme and language of Globex Corp on this browser.');
    await expect(preferences).not.toContainText('Kanop');

    await page.getByTestId('kn-settings-nav-security').click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    await expect(page.getByTestId('kn-linked-accounts-page')).toContainText(
      'External identities you can use to sign in to Globex Corp',
    );

    await page.reload();
    await expect(page.getByTestId('kn-linked-accounts-page')).toContainText(
      'External identities you can use to sign in to Globex Corp',
    );
  });

  test('the administrator sees each item of a folder, a refused file and the preview', async ({
    page,
    adminApi,
  }) => {
    const palette = derivePalette(COLOR)!;
    await answerSetup(page, {
      items: {
        productName: fromFile('branding.json'),
        brandColor: fromFile('branding.json'),
        loginMessage: fromFile('branding.json'),
        logoDark: fromFile('logo-dark.svg'),
        logoLight: { source: 'DEFAULT', file: 'logo-light.png', error: 'The image is damaged' },
        favicon: fromFile('favicon.png'),
      },
    });
    await openAs(page, adminApi, BRANDING);

    await expect(page.getByTestId('kn-admin-branding-folder-notice')).toContainText(
      'Some files were refused (1)',
    );
    await expect(page.getByTestId('kn-admin-branding-folder')).toHaveText('/etc/kanop/branding');
    await expect(page.getByTestId('kn-admin-branding-item-productName-source')).toHaveText(
      'From the folder',
    );
    await expect(page.getByTestId('kn-admin-branding-item-logoLight-source')).toHaveText('Refused');
    await expect(page.getByTestId('kn-admin-branding-item-logoLight-error')).toHaveText(
      'The image is damaged',
    );
    await expect(page.getByTestId('kn-admin-branding-item-logoLight')).toContainText(
      'logo-light.png',
    );

    const lightCard = page.getByTestId('kn-branding-preview-light-card');
    await expect(lightCard.getByTestId('kn-login-brand-welcome')).toHaveText(
      'Welcome back to Globex Corp',
    );
    await expect(lightCard.locator('img')).toHaveAttribute(
      'src',
      /^\.\/api\/v1\/admin\/branding\/assets\/logo-dark\?v=/,
    );
    await expect(page.getByTestId('kn-branding-preview-light')).toHaveAttribute(
      'style',
      new RegExp(`--kn-accent: ${COLOR}`),
    );
    await expect(page.getByTestId('kn-branding-swatch-textOnLight-color')).toHaveText(
      palette.textOnLight.color,
    );
    // The e2e server itself is not branded: the app keeps Kanop's look.
    await expect(page).toHaveTitle('Branding · Kanop');
  });
});

test.describe('organisation branding from the folder, on the branded server', () => {
  useBrandedServer();

  test('the folder branding applies before and after signing in, and the administrator sees where each item comes from', async ({
    page,
    adminApi,
    newApi,
  }) => {
    const { productName, brandColor, loginMessage } = FOLDER_BRANDING;
    const anonymous = await newApi();
    expect(await anonymous.get('/api/v1/branding')).toMatchObject({
      productName,
      brandColor,
      loginMessage,
      logoDark: { mediaType: 'image/svg+xml' },
      logoLight: null,
      favicon: null,
    });
    const palette = derivePalette(brandColor)!;
    const loaded = (image: Locator) =>
      expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
        .toBeGreaterThan(0);

    await page.goto('login');
    await expect(page).toHaveTitle(`Sign in · ${productName}`);
    await expect(page.getByTestId('kn-login-brand-welcome')).toHaveText(
      `Welcome back to ${productName}`,
    );
    await expect(page.getByTestId('kn-login-brand-message')).toHaveText(loginMessage);
    const loginLogo = page.getByTestId('kn-login-brand-logo').locator('img');
    await expect(loginLogo).toHaveAttribute('src', /^\.\/api\/v1\/branding\/assets\/logo-dark\?v=/);
    await loaded(loginLogo);
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('kn-login-submit-button')).toHaveCSS(
      'background-color',
      'rgb(138, 63, 252)',
    );

    await openAs(page, adminApi, BRANDING);
    await expect(page).toHaveTitle(`Branding · ${productName}`);
    await expect(page.getByTestId('kn-shell-logo')).toHaveAttribute('aria-label', productName);
    await loaded(page.getByTestId('kn-shell-logo').getByTestId('kn-app-logo-image'));
    expect(await cssVariable(page, '--kn-accent')).toBe(brandColor);
    expect(await cssVariable(page, '--kn-accent-text', '[tuiNavigationHeader]')).toBe(
      palette.textOnDark.color,
    );
    await expect(page.getByTestId('kn-admin-branding-folder-notice')).toContainText(
      'Branding applied',
    );
    for (const item of ['productName', 'brandColor', 'loginMessage', 'logoDark']) {
      await expect(page.getByTestId(`kn-admin-branding-item-${item}-source`)).toHaveText(
        'From the folder',
      );
    }
    for (const item of ['logoLight', 'favicon']) {
      await expect(page.getByTestId(`kn-admin-branding-item-${item}-source`)).toHaveText(
        'Kanop default',
      );
    }
    await expect(
      page.getByTestId('kn-branding-preview-light-card').getByTestId('kn-login-brand-welcome'),
    ).toHaveText(`Welcome back to ${productName}`);
  });
});
