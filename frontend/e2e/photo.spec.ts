// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { PNG, dialog, expect, notification, openAs, test, app } from './fixtures';

const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
// Relative to the page's base href (the server's base path).
const PHOTO_URL = /^\.\/api\/v1\/users\/\d+\/photo\?v=[0-9a-f]{16}$/;

test.describe('user photo', () => {
  test('a user uploads a photo, sees it in the header and on the members page, then removes it', async ({
    page,
    newUser,
  }) => {
    const { user, api } = await newUser();
    const project = await api.createProject({ privateProject: true });
    await openAs(page, api, '/profile');

    const header = page.getByTestId('kn-shell-user-avatar');
    await expect(header.locator('img')).toHaveCount(0);
    await expect(page.getByTestId('kn-profile-photo-remove-button')).toHaveCount(0);

    await page.getByTestId('kn-profile-photo-input').setInputFiles({
      name: 'me.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByTestId('kn-profile-photo-preview').locator('img')).toHaveAttribute(
      'src',
      /^blob:/,
    );
    await page.getByTestId('kn-profile-photo-save-button').click();
    await expect(notification(page, 'Photo saved.')).toBeVisible();

    const headerImage = header.locator('img');
    await expect(headerImage).toHaveAttribute('src', PHOTO_URL);
    await expect
      .poll(() => headerImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBeGreaterThan(0);
    const src = await headerImage.getAttribute('src');

    await page.goto(app(`/projects/${project.id}/members`));
    const row = page.getByTestId(`kn-project-members-row-${user.username}`);
    await expect(row.locator('kn-user-avatar img')).toHaveAttribute('src', src!);

    await page.goto(app('/profile'));
    await page.getByTestId('kn-profile-photo-remove-button').click();
    await expect(dialog(page)).toContainText('Remove your photo?');
    await page.getByTestId('kn-confirm-dialog-yes').click();
    await expect(notification(page, /Photo removed/)).toBeVisible();
    await expect(header.locator('img')).toHaveCount(0);
    await expect(page.getByTestId('kn-profile-photo-remove-button')).toHaveCount(0);
  });

  test('an SVG is refused before the upload', async ({ page, newUser }) => {
    const { api } = await newUser();
    await openAs(page, api, '/profile');
    await page.getByTestId('kn-profile-photo-input').setInputFiles({
      name: 'me.svg',
      mimeType: 'image/svg+xml',
      buffer: SVG,
    });
    await expect(page.getByTestId('kn-profile-photo-error')).toContainText(
      'Choose a PNG or JPEG image.',
    );
    await expect(page.getByTestId('kn-profile-photo-save-button')).toHaveCount(0);
  });

  test('the photo is shown to the people of the project, the initials to a visitor of a public project', async ({
    page,
    browser,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const visitor = await newUser();
    const project = await owner.api.createProject({ privateProject: false });
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    await openAs(page, owner.api, '/profile');
    await page.getByTestId('kn-profile-photo-input').setInputFiles({
      name: 'me.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await page.getByTestId('kn-profile-photo-save-button').click();
    await expect(notification(page, 'Photo saved.')).toBeVisible();

    // One browser per viewer: the versioned photo URL is kept in the browser cache.
    const ownerAvatar = (viewer: Page) =>
      viewer
        .getByTestId(`kn-project-members-row-${owner.user.username}`)
        .locator('kn-user-avatar .avatar');
    const memberPage = await browser.newPage();
    await openAs(memberPage, member.api, `/projects/${project.id}/members`);
    await expect
      .poll(() =>
        ownerAvatar(memberPage)
          .locator('img')
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(ownerAvatar(memberPage)).not.toHaveClass(/_fallback/);

    const visitorPage = await browser.newPage();
    await openAs(visitorPage, visitor.api, `/projects/${project.id}/members`);
    await expect(ownerAvatar(visitorPage)).toHaveClass(/_fallback/);
    await expect(ownerAvatar(visitorPage)).toHaveClass(/_initials/);
    await memberPage.close();
    await visitorPage.close();
  });

  test('a file that only claims to be a PNG is refused by the server', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    await openAs(page, api, '/profile');
    await page.getByTestId('kn-profile-photo-input').setInputFiles({
      name: 'me.png',
      mimeType: 'image/png',
      buffer: SVG,
    });
    await page.getByTestId('kn-profile-photo-save-button').click();
    await expect(page.getByTestId('kn-profile-photo-error')).toContainText(
      'Choose a PNG or JPEG image.',
    );
    await expect(page.getByTestId('kn-shell-user-avatar').locator('img')).toHaveCount(0);
  });
});
