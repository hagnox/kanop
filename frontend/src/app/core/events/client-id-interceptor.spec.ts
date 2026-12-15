// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ClientId } from './client-id';
import { clientIdInterceptor } from './client-id-interceptor';

describe('clientIdInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let current: string;

  beforeEach(() => {
    current = 'tab-1';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([clientIdInterceptor])),
        provideHttpClientTesting(),
        { provide: ClientId, useValue: { value: () => current } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('sends the id of the tab with API calls, read at each request', () => {
    http.put('/api/v1/stories/4', {}).subscribe();
    expect(controller.expectOne('/api/v1/stories/4').request.headers.get('X-Kanop-Client')).toBe(
      'tab-1',
    );
    current = 'tab-2';
    http.get('/api/v1/projects').subscribe();
    expect(controller.expectOne('/api/v1/projects').request.headers.get('X-Kanop-Client')).toBe(
      'tab-2',
    );
  });

  it('leaves other requests alone', () => {
    http.get('/i18n/en.json').subscribe();
    expect(controller.expectOne('/i18n/en.json').request.headers.has('X-Kanop-Client')).toBe(false);
  });
});
