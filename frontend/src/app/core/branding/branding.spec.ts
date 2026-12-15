// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { brandingSettings } from '../admin/testing';
import { brandStylesheet, derivePalette } from './brand-palette';
import { Branding, DEFAULT_BRANDING, logoFor } from './branding';

describe('Branding', () => {
  let branding: Branding;
  let http: HttpTestingController;
  let icon: HTMLLinkElement;
  const style = () => document.getElementById('kn-brand-palette');

  beforeEach(() => {
    icon = document.head.appendChild(document.createElement('link'));
    icon.rel = 'icon';
    icon.type = 'image/x-icon';
    icon.setAttribute('href', 'favicon.ico');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    branding = TestBed.inject(Branding);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    icon.remove();
    style()?.remove();
  });

  it('starts with the Kanop defaults and changes nothing in the document', () => {
    TestBed.tick();
    expect(branding.settings()).toEqual(DEFAULT_BRANDING);
    expect(branding.productName()).toBe('Kanop');
    expect(branding.palette()).toBeNull();
    expect(style()).toBeNull();
    expect(icon.getAttribute('href')).toBe('favicon.ico');
  });

  it('loads the branding once and applies its colour and favicon to the document', async () => {
    const loaded = branding.load();
    http.expectOne('/api/v1/branding').flush(brandingSettings());
    await loaded;
    TestBed.tick();
    expect(branding.productName()).toBe('Acme');
    expect(style()?.parentElement).toBe(document.head);
    expect(style()?.textContent).toBe(brandStylesheet(derivePalette('#1a237e')!));
    expect(icon.getAttribute('href')).toBe('./api/v1/branding/assets/favicon?v=bb');
    expect(icon.getAttribute('type')).toBe('image/png');
  });

  it('keeps the defaults when the branding cannot be read', async () => {
    const loaded = branding.load();
    http
      .expectOne('/api/v1/branding')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await expect(loaded).resolves.toBeUndefined();
    expect(branding.settings()).toEqual(DEFAULT_BRANDING);
  });

  it('follows a change without a reload, back to the Kanop look', () => {
    branding.set(brandingSettings());
    TestBed.tick();
    branding.set(brandingSettings({ brandColor: '#ffcc00' }));
    TestBed.tick();
    expect(document.querySelectorAll('#kn-brand-palette')).toHaveLength(1);
    expect(style()?.textContent).toContain('--kn-accent: #ffcc00;');

    branding.set(DEFAULT_BRANDING);
    TestBed.tick();
    expect(style()).toBeNull();
    expect(icon.getAttribute('href')).toBe('favicon.ico');
    expect(icon.getAttribute('type')).toBe('image/x-icon');
  });
});

describe('logoFor', () => {
  it('takes the light logo on light surfaces, else the dark one, else the Kanop mark', () => {
    expect(logoFor('light', '/dark', '/light')).toBe('/light');
    expect(logoFor('dark', '/dark', '/light')).toBe('/dark');
    expect(logoFor('light', '/dark', null)).toBe('/dark');
    expect(logoFor('dark', null, '/light')).toBeNull();
    expect(logoFor('light', null, null)).toBeNull();
  });
});
