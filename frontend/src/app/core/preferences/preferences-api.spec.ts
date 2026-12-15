// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Preferences } from '../../model/preferences';
import { PreferencesApi } from './preferences-api';

describe('PreferencesApi', () => {
  let api: PreferencesApi;
  let http: HttpTestingController;
  const prefs: Preferences = { emailNotifications: true, language: 'en' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PreferencesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the preferences of the current user', () => {
    let result: Preferences | null = null;
    api.get().subscribe((value) => (result = value));
    const req = http.expectOne('/api/v1/me/preferences');
    expect(req.request.method).toBe('GET');
    req.flush(prefs);
    expect(result).toEqual(prefs);
  });

  it('replaces the preferences', () => {
    const next: Preferences = { emailNotifications: false, language: 'fr' };
    let result: Preferences | null = null;
    api.update(next).subscribe((value) => (result = value));
    const req = http.expectOne('/api/v1/me/preferences');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(next);
    req.flush(next);
    expect(result).toEqual(next);
  });
});
