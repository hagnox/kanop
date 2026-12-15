// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AssistantSettingsRequest } from '../../model/assistant';
import { AssistantAdminApi } from './assistant-admin-api';
import { assistantSettings, configuredAssistant } from './testing';

const URL = '/api/v1/admin/assistant-settings';

describe('AssistantAdminApi', () => {
  let api: AssistantAdminApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AssistantAdminApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the settings', () => {
    let received: unknown;
    api.get().subscribe((settings) => (received = settings));
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('GET');
    req.flush(assistantSettings());
    expect(received).toEqual(assistantSettings());
  });

  it('saves every setting at once', () => {
    const request: AssistantSettingsRequest = {
      provider: 'OLLAMA',
      baseUrl: 'http://localhost:11434',
      model: 'llama',
      apiKey: null,
      enabled: false,
      consent: false,
      allowedProjectIds: [3],
      usageCap: 100,
      usageUnit: 'REQUESTS',
      usagePeriod: 'DAY',
    };
    api.update(request).subscribe();
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(request);
    req.flush(configuredAssistant());
  });

  it('deletes the key and tests the saved settings', () => {
    api.deleteApiKey().subscribe();
    const remove = http.expectOne(`${URL}/api-key`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(configuredAssistant({ apiKeyStored: false, enabled: false }));

    let ok: boolean | undefined;
    api.test().subscribe((result) => (ok = result.ok));
    const test = http.expectOne(`${URL}/test`);
    expect(test.request.method).toBe('POST');
    test.flush({ ok: true, outcome: 'OK', providerStatus: 200, providerCode: null });
    expect(ok).toBe(true);
  });
});
