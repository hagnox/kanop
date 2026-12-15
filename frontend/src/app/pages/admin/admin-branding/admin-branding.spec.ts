// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AdminTestBed,
  brandingSettings,
  brandingSetup,
  byTestId,
  configureAdminTest,
} from '../../../core/admin/testing';
import { derivePalette } from '../../../core/branding/brand-palette';
import { BrandingSetup } from '../../../model/branding';
import { AdminBranding } from './admin-branding';

const SETUP = '/api/v1/admin/branding';

describe('AdminBranding', () => {
  let fixture: ComponentFixture<AdminBranding>;
  let bed: AdminTestBed;
  const root = () => fixture.nativeElement as HTMLElement;
  const el = (testId: string) => byTestId(root(), testId);
  const text = (testId: string) => el(testId)?.textContent?.trim() ?? '';

  async function show(setup: BrandingSetup): Promise<void> {
    fixture = TestBed.createComponent(AdminBranding);
    await fixture.whenStable();
    bed.http.expectOne(SETUP).flush(setup);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    bed = await configureAdminTest(AdminBranding, [provideRouter([])]);
  });

  afterEach(() => bed.http.verify());

  it('shows the skeleton while the set-up loads, then the items without any form', async () => {
    fixture = TestBed.createComponent(AdminBranding);
    await fixture.whenStable();
    expect(el('kn-admin-branding-loading')).toBeTruthy();
    bed.http.expectOne(SETUP).flush(brandingSetup());
    await fixture.whenStable();

    expect(el('kn-admin-branding-loading')).toBeNull();
    expect(root().querySelector('form, input, textarea, button[type="submit"]')).toBeNull();
    expect(text('kn-admin-branding-item-productName-source')).toBe('admin.branding.source.file');
    expect(el('kn-admin-branding-item-productName-source')?.getAttribute('data-appearance')).toBe(
      'positive',
    );
    expect(text('kn-admin-branding-item-logoDark')).toContain('logo-dark.svg');
    expect(text('kn-admin-branding-item-logoLight-source')).toBe('admin.branding.source.default');
    expect(text('kn-admin-branding-item-logoLight')).toContain('logo-light.png | logo-light.svg');
    expect(text('kn-admin-branding-folder')).toBe('/etc/kanop/branding');
    expect(text('kn-admin-branding-folder-notice')).toBe('admin.branding.notice.applied');
  });

  it('shows a load failure with a retry', async () => {
    fixture = TestBed.createComponent(AdminBranding);
    await fixture.whenStable();
    bed.http
      .expectOne(SETUP)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(text('kn-admin-branding-error')).toContain('errors.FORBIDDEN');

    el('kn-admin-branding-retry-button')!.click();
    bed.http.expectOne(SETUP).flush(brandingSetup());
    await fixture.whenStable();
    expect(el('kn-admin-branding-error')).toBeNull();
    expect(el('kn-admin-branding-items')).toBeTruthy();
  });

  it('shows a refused file with its error and a warning; the other items stay from the folder', async () => {
    const setup = brandingSetup();
    await show({
      ...setup,
      items: {
        ...setup.items,
        logoDark: { source: 'DEFAULT', file: 'logo-dark.png', error: 'The image is damaged' },
      },
      ignoredKeys: ['brandColour'],
    });

    expect(text('kn-admin-branding-item-logoDark-source')).toBe('admin.branding.source.refused');
    expect(el('kn-admin-branding-item-logoDark-source')?.getAttribute('data-appearance')).toBe(
      'negative',
    );
    expect(text('kn-admin-branding-item-logoDark-error')).toBe('The image is damaged');
    expect(text('kn-admin-branding-item-logoDark')).toContain('logo-dark.png');
    expect(text('kn-admin-branding-folder-notice')).toBe('admin.branding.notice.refused');
    expect(text('kn-admin-branding-item-favicon-source')).toBe('admin.branding.source.file');
    expect(text('kn-admin-branding-ignored-keys')).toBe('admin.branding.notice.ignoredKeys');
  });

  it('says when no folder is configured, and when the folder cannot be read', async () => {
    await show(
      brandingSetup({ folder: null, branding: brandingSettings({ productName: 'Kanop' }) }),
    );
    expect(text('kn-admin-branding-folder-notice')).toBe('admin.branding.notice.noFolder');
    expect(el('kn-admin-branding-folder-notice')?.getAttribute('role')).toBeNull();
    expect(el('kn-admin-branding-folder')).toBeNull();
    expect(text('kn-admin-branding-setup')).toContain('KANOP_BRANDING_DIR=/etc/kanop/branding');
    expect(text('kn-admin-branding-example')).toContain('"productName"');

    fixture.destroy();
    await show(brandingSetup({ folderError: 'The folder does not exist or is not a directory' }));
    expect(text('kn-admin-branding-folder-notice')).toBe('admin.branding.notice.folderError');
    expect(el('kn-admin-branding-folder-notice')?.getAttribute('role')).toBe('alert');
  });

  it('previews the branding of the folder in both themes with its derived colours', async () => {
    await show(brandingSetup());

    const light = el('kn-branding-preview-light')!;
    expect(light.getAttribute('style')).toContain(
      `--kn-accent: ${derivePalette('#1a237e')!.accent}`,
    );
    expect(el('kn-branding-preview-dark')).toBeTruthy();
    expect(
      root()
        .querySelector('[data-testid="kn-branding-preview-light-card"] img')
        ?.getAttribute('src'),
    ).toBe('./api/v1/admin/branding/assets/logo-dark?v=aa');
    expect(el('kn-branding-swatches-none')).toBeNull();
  });
});
