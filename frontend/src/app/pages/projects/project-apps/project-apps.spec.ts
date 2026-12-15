// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { EnabledApp, ProjectApp } from '../../../model/apps';
import { Project } from '../../../model/project';
import { ProjectApps } from './project-apps';

const project = (apps: EnabledApp[] = [], archived = false): Project => ({
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: '2026-01-15',
  endDate: null,
  privateProject: false,
  archived,
  planningPoker: 'FIBONACCI',
  owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles: ['PRODUCT_OWNER'],
  owned: false,
  team: { id: 1, name: 'Team' },
  apps,
});

const app = (overrides: Partial<ProjectApp> = {}): ProjectApp => ({
  id: 'forge-automation',
  name: 'Forge automation',
  description: 'Moves stories.',
  docsPath: 'user-guide/apps/',
  enabled: false,
  active: false,
  updatedAt: null,
  updatedBy: null,
  ...overrides,
});

describe('ProjectApps', () => {
  let fixture: ComponentFixture<ProjectApps>;
  let http: HttpTestingController;
  let context: ProjectContext;
  const notify = vi.fn((..._args: unknown[]) => of(undefined));
  const base = '/api/v1/projects/5/apps';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(
    editable: boolean,
    apps: EnabledApp[] = [],
    archived = false,
    docsUrl: string | null = 'https://docs.example.test/kanop',
  ) {
    await TestBed.configureTestingModule({
      imports: [
        ProjectApps,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).config.set({
      registrationEnabled: false,
      pushEnabled: true,
      docsUrl,
      oidcProviders: [],
      saml2Providers: [],
    });
    context = TestBed.inject(ProjectContext);
    context.set(project(apps, archived));
    fixture = TestBed.createComponent(ProjectApps);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('editable', editable);
    await fixture.whenStable();
  }

  async function flush(apps: ProjectApp[]) {
    http.expectOne(base).flush(apps);
    await fixture.whenStable();
  }

  afterEach(() => {
    http.verify();
    notify.mockClear();
  });

  it('lists each app with its state and documentation link', async () => {
    await render(true);
    expect(query('kn-project-apps-loading')).toBeTruthy();
    await flush([app()]);
    expect(query('kn-project-app-forge-automation-name')!.textContent).toContain(
      'apps.forge-automation.name',
    );
    expect(query('kn-project-app-forge-automation-state')!.dataset['appState']).toBe('available');
    expect(query<HTMLAnchorElement>('kn-project-app-forge-automation-docs')!.href).toBe(
      'https://docs.example.test/kanop/en/user-guide/apps/',
    );
    expect(query('kn-project-app-forge-automation-enable')).toBeTruthy();
  });

  it('enables an app and updates the open project so its screens show', async () => {
    await render(true);
    await flush([app()]);
    query('kn-project-app-forge-automation-enable')!.click();
    const request = http.expectOne(`${base}/forge-automation/enable`);
    expect(request.request.method).toBe('POST');
    request.flush(app({ enabled: true, active: true }));
    await fixture.whenStable();
    http.expectNone(base);
    expect(context.isAppActive('forge-automation')).toBe(true);
    expect(query('kn-project-app-forge-automation-state')!.dataset['appState']).toBe('active');
    expect(query('kn-project-app-forge-automation-disable')).toBeTruthy();
    expect(notify.mock.calls[0][0]).toBe('apps.enabled');
  });

  it('disables an app, which stays listed as available', async () => {
    await render(true, [{ id: 'forge-automation', active: true }]);
    await flush([app({ enabled: true, active: true })]);
    query('kn-project-app-forge-automation-disable')!.click();
    http.expectOne(`${base}/forge-automation/disable`).flush(app());
    await fixture.whenStable();
    expect(context.isAppActive('forge-automation')).toBe(false);
    expect(query('kn-project-app-forge-automation-enable')).toBeTruthy();
  });

  it('shows no documentation link when the server names no documentation', async () => {
    await render(true, [], false, null);
    await flush([app()]);
    expect(query('kn-project-app-forge-automation-docs')).toBeNull();
    expect(query('kn-project-app-forge-automation-enable')).toBeTruthy();
  });

  it('shows a reader outside the project whether the app acts', async () => {
    await render(false);
    await flush([app({ enabled: null })]);
    expect(query('kn-project-app-forge-automation-state')!.dataset['appState']).toBe('available');
    expect(query('kn-project-app-forge-automation-enable')).toBeNull();
  });

  it('is read only for other members and on an archived project', async () => {
    await render(false, [], true);
    await flush([app()]);
    expect(query('kn-project-apps-readonly')!.textContent).toContain('apps.archivedNotice');
    expect(query('kn-project-app-forge-automation-enable')).toBeNull();
  });

  it('reloads when the project apps change elsewhere', async () => {
    await render(false);
    await flush([app()]);
    context.set(project([{ id: 'forge-automation', active: true }]));
    await fixture.whenStable();
    await flush([app({ enabled: true, active: true })]);
    expect(query('kn-project-app-forge-automation-state')!.dataset['appState']).toBe('active');
  });

  it('shows the error code of a refused switch and reloads', async () => {
    await render(true);
    await flush([app()]);
    query('kn-project-app-forge-automation-enable')!.click();
    http
      .expectOne(`${base}/forge-automation/enable`)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    await flush([app()]);
    expect(notify.mock.calls[0][1]).toEqual({ appearance: 'negative' });
    expect(query('kn-project-app-forge-automation-enable')).toBeTruthy();
  });

  it('shows a retry when the apps cannot be loaded', async () => {
    await render(true);
    http.expectOne(base).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    query('kn-project-apps-retry')!.click();
    await flush([]);
    expect(query('kn-project-apps-empty')).toBeTruthy();
  });
});
