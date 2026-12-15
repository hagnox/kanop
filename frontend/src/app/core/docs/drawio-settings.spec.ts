// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthConfig } from '../../model/user';
import { Auth } from '../auth/auth';
import { DrawioSettings } from './drawio-settings';

const CONFIG = '/api/v1/auth/config';

function config(drawioUrl: string | null): AuthConfig {
  return {
    registrationEnabled: false,
    pushEnabled: true,
    drawioUrl,
    oidcProviders: [],
    saml2Providers: [],
  };
}

describe('DrawioSettings', () => {
  let service: DrawioSettings;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DrawioSettings);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the public configuration once and gives the draw.io origin', () => {
    expect(service.origin()).toBeNull();
    service.ensureLoaded();
    service.ensureLoaded();
    http.expectOne(CONFIG).flush(config('https://embed.diagrams.net'));
    expect(service.origin()).toBe('https://embed.diagrams.net');
    service.ensureLoaded();
  });

  it('is off without a draw.io address', () => {
    TestBed.inject(Auth).config.set(config(null));
    service.ensureLoaded();
    expect(service.origin()).toBeNull();
  });

  it('asks again after a failed read', () => {
    service.ensureLoaded();
    http.expectOne(CONFIG).flush(null, { status: 500, statusText: 'Error' });
    service.ensureLoaded();
    http.expectOne(CONFIG).flush(config('http://localhost:8085'));
    expect(service.origin()).toBe('http://localhost:8085');
  });
});
