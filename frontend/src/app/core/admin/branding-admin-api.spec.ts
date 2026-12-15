// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BrandingSetup } from '../../model/branding';
import { BrandingAdminApi } from './branding-admin-api';
import { brandingSetup } from './testing';

describe('BrandingAdminApi', () => {
  let api: BrandingAdminApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(BrandingAdminApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the branding set-up of the server', () => {
    let setup: BrandingSetup | undefined;
    api.get().subscribe((answer) => (setup = answer));
    const req = http.expectOne('/api/v1/admin/branding');
    expect(req.request.method).toBe('GET');
    req.flush(brandingSetup());
    expect(setup?.folder).toBe('/etc/kanop/branding');
  });
});
