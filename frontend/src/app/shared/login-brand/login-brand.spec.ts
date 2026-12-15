// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { byTestId } from '../../core/admin/testing';
import { LoginBrand } from './login-brand';

describe('LoginBrand', () => {
  let fixture: ComponentFixture<LoginBrand>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        LoginBrand,
        TranslocoTestingModule.forRoot({
          langs: { en: { login: { title: 'Sign in', subtitle: 'Welcome back to {{ name }}' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginBrand);
    fixture.componentRef.setInput('name', 'Acme');
  });

  it('welcomes with the product name and shows the Kanop mark without a logo', async () => {
    await fixture.whenStable();
    expect(el('kn-login-brand-welcome')?.textContent?.trim()).toBe('Welcome back to Acme');
    expect(el('kn-app-logo-mark')).toBeTruthy();
    expect(el('kn-login-brand-message')).toBeNull();
  });

  it('shows the given logo as an image', async () => {
    fixture.componentRef.setInput('logo', '/api/v1/branding/assets/logo-light?v=1');
    await fixture.whenStable();
    expect(el('kn-app-logo-image')?.getAttribute('src')).toBe(
      './api/v1/branding/assets/logo-light?v=1',
    );
    expect(el('kn-app-logo-image')?.tagName).toBe('IMG');
  });

  it('shows the message as plain text, markup and links included as typed', async () => {
    const message = 'Use your <b>Acme</b> account.\nHelp: https://evil.example/login';
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('name', '<i>Acme</i>');
    await fixture.whenStable();
    const paragraph = el('kn-login-brand-message')!;
    expect(paragraph.textContent).toBe(message);
    expect(paragraph.children).toHaveLength(0);
    expect(el('kn-login-brand-welcome')?.textContent?.trim()).toBe('Welcome back to <i>Acme</i>');
    expect(el('kn-login-brand-welcome')?.children).toHaveLength(0);
  });
});
