// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { appUrlInterceptor } from './app-url-interceptor';

describe('appUrlInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([appUrlInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sends application paths relative to the document base', () => {
    http.get('/api/v1/me').subscribe();
    http.get('/i18n/en.json').subscribe();

    backend.expectOne('./api/v1/me').flush({});
    backend.expectOne('./i18n/en.json').flush({});
  });

  it('leaves other URLs alone', () => {
    http.get('https://forge.example.test/api').subscribe();
    http.get('//cdn.example.test/x').subscribe();

    backend.expectOne('https://forge.example.test/api').flush({});
    backend.expectOne('//cdn.example.test/x').flush({});
  });
});
