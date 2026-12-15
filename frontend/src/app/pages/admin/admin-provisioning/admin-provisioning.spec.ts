// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { Auth } from '../../../core/auth/auth';
import { AdminProvisioning } from './admin-provisioning';

const CONFIG = '/api/v1/auth/config';

describe('AdminProvisioning', () => {
  let fixture: ComponentFixture<AdminProvisioning>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const text = (testId: string) => el(testId)?.textContent?.trim() ?? '';

  const configure = (docsUrl: string | null) =>
    TestBed.inject(Auth).config.set({
      registrationEnabled: false,
      pushEnabled: true,
      docsUrl,
      oidcProviders: [],
      saml2Providers: [],
    });

  const show = async () => {
    fixture = TestBed.createComponent(AdminProvisioning);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    bed = await configureAdminTest(AdminProvisioning, [provideRouter([])]);
  });

  afterEach(() => bed.http.verify());

  it('gives the SCIM address of this server, the token page and the userName mapping', async () => {
    configure(null);
    await show();

    expect(text('kn-admin-provisioning-url')).toBe(`${location.origin}/scim/v2`);
    expect(el('kn-admin-provisioning-copy-url-button')).toBeTruthy();
    expect(text('kn-admin-provisioning-resources')).toBe(
      'admin.provisioning.connection.resourceList',
    );
    expect(el('kn-admin-provisioning-tokens-link')?.getAttribute('href')).toBe('/settings/tokens');
    expect(text('kn-admin-provisioning-mapping')).toContain('mailNickname');
    expect(text('kn-admin-provisioning-mapping')).toContain('admin.provisioning.mapping.okta');
  });

  it('links to the documentation only when the server names one', async () => {
    configure('https://docs.example.test/kanop');
    await show();
    expect(el('kn-admin-provisioning-docs-link')?.getAttribute('href')).toBe(
      'https://docs.example.test/kanop/en/administration/provisioning/',
    );

    TestBed.inject(Auth).config.set(null);
    fixture.componentRef.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(el('kn-admin-provisioning-docs-link')).toBeNull();
  });

  it('loads the server configuration when it is not known yet', async () => {
    fixture = TestBed.createComponent(AdminProvisioning);
    await fixture.whenStable();
    bed.http.expectOne(CONFIG).flush({
      registrationEnabled: false,
      pushEnabled: true,
      docsUrl: 'https://docs.example.test/kanop',
      oidcProviders: [],
      saml2Providers: [],
    });
    await fixture.whenStable();

    expect(el('kn-admin-provisioning-docs-link')).toBeTruthy();
  });
});
