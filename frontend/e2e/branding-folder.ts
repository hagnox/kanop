// SPDX-License-Identifier: AGPL-3.0-only
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The branding folder of the branded e2e server (playwright.config.ts writes it before the start, branding.spec.ts
 * checks what the server applies from it). Kept apart from the fixtures: the config loads it outside the test runner.
 */
export const FOLDER_BRANDING = {
  productName: 'Initech Works',
  brandColor: '#8a3ffc',
  loginMessage: 'Sign in with your Initech account.',
};

const LOGO_DARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32" width="120" height="32">' +
  '<rect width="32" height="32" rx="6" fill="#8a3ffc"/>' +
  '<text x="40" y="22" font-size="16" fill="#ffffff">Initech</text></svg>';

export function writeBrandingFolder(dir: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'branding.json'), JSON.stringify(FOLDER_BRANDING, null, 2));
  writeFileSync(join(dir, 'logo-dark.svg'), LOGO_DARK);
}
