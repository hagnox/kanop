// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Auth } from '../../../core/auth/auth';
import { User } from '../../../model/user';
import { SecuritySettings } from './security-settings';

describe('SecuritySettings', () => {
  let fixture: ComponentFixture<SecuritySettings>;
  const ada: User = {
    id: 1,
    username: 'ada',
    email: 'ada@x.io',
    firstName: 'Ada',
    lastName: 'Lovelace',
    admin: false,
    passwordSet: true,
  };
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function render(user: User): Promise<void> {
    TestBed.configureTestingModule({
      imports: [SecuritySettings, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    });
    TestBed.inject(Auth).me.set(user);
    fixture = TestBed.createComponent(SecuritySettings);
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/auth/config').flush({ oidcProviders: [], saml2Providers: [] });
    http.expectOne('/api/v1/me/identities').flush([]);
    await fixture.whenStable();
  }

  it('shows the password form and the linked accounts under Settings > My account', async () => {
    await render(ada);
    expect(el('kn-security-settings-title')?.textContent).toContain('settings.sections.security');
    expect(el('kn-page-crumb-settings')?.getAttribute('href')).toBe('/settings');
    expect(el('kn-page-crumb-settings-personal')?.getAttribute('href')).toBe('/settings/display');
    expect(el('kn-profile-password-form')).toBeTruthy();
    expect(el('kn-linked-accounts-page')).toBeTruthy();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('explains the missing password of an account that signs in through SSO', async () => {
    await render({ ...ada, passwordSet: false });
    expect(el('kn-profile-password-form')).toBeNull();
    expect(el('kn-profile-info-no-password')?.textContent).toContain('profile.password.none');
    expect(el('kn-linked-accounts-page')).toBeTruthy();
  });
});
