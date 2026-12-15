// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, RoutesRecognized, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { routes } from './app.routes';
import { scriptingStatus } from './core/admin/testing';
import { LEGACY_REDIRECTS } from './core/routing/legacy-redirects';
import { SETTINGS_ROUTES } from './pages/settings/settings.routes';
import { NotFound } from './pages/not-found/not-found';

describe('routes', () => {
  it('sends an anonymous user opening an unknown path to the login page with the return url', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const recognized: string[] = [];
    router.events.subscribe((event) => {
      if (event instanceof RoutesRecognized) {
        recognized.push(event.urlAfterRedirects);
      }
    });
    void router.navigateByUrl('/unknown/path');
    const request = await vi.waitFor(() => http.expectOne('/api/v1/me'));
    request.flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    await vi.waitFor(() => expect(recognized).toContain('/login?returnUrl=%2Funknown%2Fpath'), {
      timeout: 4000,
    });
  });

  it('shows the not found page for an unknown path inside the application', async () => {
    const shell = routes.find((route) => route.path === '');
    const wildcard = shell?.children?.find((route) => route.path === '**');
    expect(wildcard?.title).toBe('titles.notFound');
    expect(await wildcard?.loadComponent?.()).toBe(NotFound);
  });

  it('sends every former address to its new page in one hop, keeping the query', async () => {
    const blank = { loadComponent: () => Promise.resolve(NotFound) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          ...LEGACY_REDIRECTS,
          { path: 'profile', ...blank },
          { path: 'teams', children: [{ path: '**', ...blank }] },
          { path: 'settings', children: [{ path: '**', ...blank }] },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    const go = async (url: string) => {
      await router.navigateByUrl(url);
      return router.url;
    };
    expect(await go('/profile/preferences')).toBe('/settings/display');
    expect(await go('/profile/emails?from=mail')).toBe('/settings/notifications?from=mail');
    expect(await go('/profile/identities?linked=github')).toBe('/settings/security?linked=github');
    expect(await go('/profile/tokens')).toBe('/settings/tokens');
    expect(await go('/profile/forges')).toBe('/settings/forges');
    expect(await go('/profile/teams')).toBe('/teams');
    expect(await go('/profile/teams/4')).toBe('/teams/4');
    expect(await go('/profile/admin')).toBe('/settings/admin/users');
    expect(await go('/profile/admin/users?q=ada')).toBe('/settings/admin/users?q=ada');
    expect(await go('/admin')).toBe('/settings/admin/users');
    expect(await go('/admin/scripting')).toBe('/settings/admin/scripting');
    expect(await go('/notifications')).toBe('/settings/notifications');
    expect(await go('/account')).toBe('/profile');
    expect(await go('/account/tokens')).toBe('/settings/tokens');
    expect(await go('/account/identities?linked=github')).toBe('/settings/security?linked=github');
    expect(await go('/account/notifications')).toBe('/settings/notifications');
    // One hop: no former address leads to another former one.
    const former = LEGACY_REDIRECTS.map((route) => route.path!.split('/:')[0]);
    for (const route of LEGACY_REDIRECTS) {
      const target = await go('/' + route.path!.replace(':teamId', '4').replace(':page', 'users'));
      expect(former.some((path) => target.split('?')[0] === '/' + path)).toBe(false);
    }
  });

  /** Opens `url` through the settings routes; `scripting` answers the status. */
  async function openSettings(
    url: string,
    admin: boolean,
    { scripting }: { scripting?: boolean } = {},
  ): Promise<string> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideRouter([{ path: 'settings', children: SETTINGS_ROUTES }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    });
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const navigation = router.navigateByUrl(url);
    // The guards ask only once the lazy settings routes are loaded, slow on a loaded machine.
    const loaded = { timeout: 5000 };
    const me = await vi.waitFor(() => http.expectOne('/api/v1/me'), loaded);
    me.flush({ id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin });
    if (scripting !== undefined) {
      const status = await vi.waitFor(
        () => http.expectOne('/api/v1/admin/scripting/status'),
        loaded,
      );
      status.flush(scriptingStatus({ enabled: scripting }));
    }
    await navigation;
    return router.url;
  }

  it('opens the instance pages for an administrator only, the others land on the hub', async () => {
    for (const page of ['users', 'branding', 'audit', 'provisioning']) {
      expect(await openSettings(`/settings/admin/${page}`, false)).toBe('/settings/display');
      expect(await openSettings(`/settings/admin/${page}`, true)).toBe(`/settings/admin/${page}`);
    }
    expect(await openSettings('/settings/admin', true)).toBe('/settings/admin/users');
  });

  it('opens the scripts page only where scripting is enabled, else the first instance page', async () => {
    expect(await openSettings('/settings/admin/scripting', true, { scripting: false })).toBe(
      '/settings/admin/access',
    );
    expect(await openSettings('/settings/admin/scripting', true, { scripting: true })).toBe(
      '/settings/admin/scripting',
    );
  });

  it('opens Projects I manage without a guard: the page shows its own loading and error states', () => {
    const projects = SETTINGS_ROUTES[0].children!.find((route) => route.path === 'projects')!;
    expect(projects.canActivate).toBeUndefined();
  });
});
