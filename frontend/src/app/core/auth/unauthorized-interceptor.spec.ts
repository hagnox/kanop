// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Auth } from './auth';
import { unauthorizedInterceptor } from './unauthorized-interceptor';

describe('unauthorizedInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([unauthorizedInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  it('clears the user and goes to the login page on a 401 from the API', () => {
    const auth = TestBed.inject(Auth);
    auth.me.set({ id: 1, username: 'jdoe', email: '', firstName: '', lastName: '', admin: false });
    let status = 0;
    http.get('/api/v1/projects').subscribe({ error: (error) => (status = error.status) });
    controller.expectOne('/api/v1/projects').flush({}, unauthorized);
    expect(status).toBe(401);
    expect(auth.me()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/' } });
  });

  it.each(['/api/v1/me', '/api/v1/auth/login'])('ignores a 401 from %s', (url) => {
    http.get(url).subscribe({ error: () => undefined });
    controller.expectOne(url).flush({}, unauthorized);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignores other statuses', () => {
    http.get('/api/v1/projects').subscribe({ error: () => undefined });
    controller.expectOne('/api/v1/projects').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(navigate).not.toHaveBeenCalled();
  });
});
