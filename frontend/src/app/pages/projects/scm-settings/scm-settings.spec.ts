// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { connection, repository, scmRules, scmSettings } from '../../../core/scm/testing';
import { EnabledApp } from '../../../model/apps';
import { Project, ProjectRole } from '../../../model/project';
import { ScmSettings } from './scm-settings';

const AUTOMATION_ON: EnabledApp[] = [{ id: 'forge-automation', active: true }];

const project = (roles: ProjectRole[], archived = false, apps = AUTOMATION_ON): Project => ({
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
  myRoles: roles,
  owned: false,
  team: { id: 1, name: 'Team' },
  apps,
});

describe('ScmSettings', () => {
  let fixture: ComponentFixture<ScmSettings>;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/scm';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(roles: ProjectRole[], archived = false, apps = AUTOMATION_ON) {
    await TestBed.configureTestingModule({
      imports: [
        ScmSettings,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: () => of(true) } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(project(roles, archived, apps));
    fixture = TestBed.createComponent(ScmSettings);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('pkey', 'KAN');
    await fixture.whenStable();
  }
  const flushManagerRequests = async () => {
    http.expectOne(`${base}/connections`).flush([connection()]);
    await fixture.whenStable();
    http.expectOne(`${base}/repositories`).flush([repository()]);
    http.expectOne(`${base}/settings`).flush(scmSettings());
    http.expectOne(`${base}/rules`).flush(scmRules());
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('lets a scrum master see and edit connections, repositories and the reference format', async () => {
    await render(['SCRUM_MASTER']);
    await flushManagerRequests();
    expect(query('kn-scm-new')).toBeTruthy();
    expect(query('kn-scm-link-form')).toBeTruthy();
    expect(query('kn-scm-reference-save-button')).toBeTruthy();
    expect(query('kn-scm-rules-save-button')).toBeTruthy();
    expect(query('kn-scm-readonly')).toBeNull();
  });

  it.each([['disabled', []]])(
    'hides the automatic transitions behind a pointer to Apps while the app is %s',
    async (_, apps: EnabledApp[]) => {
      await render(['SCRUM_MASTER'], false, apps);
      http.expectOne(`${base}/connections`).flush([connection()]);
      await fixture.whenStable();
      http.expectOne(`${base}/repositories`).flush([repository()]);
      http.expectOne(`${base}/settings`).flush(scmSettings());
      http.expectNone(`${base}/rules`);
      await fixture.whenStable();
      expect(query('kn-scm-rules-form')).toBeNull();
      expect(query('kn-scm-rules-app-off')!.textContent).toContain('scm.rules.appOff');
      expect(query('kn-scm-rules-app-link')!.getAttribute('href')).toMatch(/\/apps$/);
    },
  );

  it('shows only the linked repositories, read only, to a team member', async () => {
    await render(['TEAM_MEMBER']);
    http.expectNone(`${base}/connections`);
    http.expectNone(`${base}/settings`);
    http.expectNone(`${base}/rules`);
    http.expectOne(`${base}/repositories`).flush([repository()]);
    await fixture.whenStable();
    expect(query('kn-scm-members-hint')).toBeTruthy();
    expect(query('kn-scm-repository-8-path')).toBeTruthy();
    expect(query('kn-scm-new')).toBeNull();
    expect(query('kn-scm-link-form')).toBeNull();
    expect(query('kn-scm-repository-8-unlink')).toBeNull();
    expect(query('kn-scm-reference-form')).toBeNull();
    expect(query('kn-scm-rules-form')).toBeNull();
  });

  it('is read only for a product owner on an archived project', async () => {
    await render(['PRODUCT_OWNER'], true);
    await flushManagerRequests();
    expect(query('kn-scm-readonly')!.textContent).toContain('scm.archivedNotice');
    expect(query('kn-scm-new')).toBeNull();
    expect(query('kn-scm-link-form')).toBeNull();
    expect(query('kn-scm-reference-save-button')).toBeNull();
    expect(query('kn-scm-rules-save-button')).toBeNull();
    expect(query<HTMLInputElement>('kn-scm-rule-closeTasksOnMerge')!.disabled).toBe(true);
    expect(query('kn-scm-connection-3-edit')).toBeNull();
  });

  it('explains a missing server encryption key at the section level', async () => {
    await render(['SCRUM_MASTER']);
    await flushManagerRequests();
    query('kn-scm-new')!.click();
    await fixture.whenStable();
    const input = (id: string, value: string) => {
      const field = query<HTMLInputElement>(id)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    input('kn-scm-form-name-input', 'GH');
    input('kn-scm-form-secret-input', '0123456789abcdef');
    query<HTMLFormElement>('kn-scm-connection-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    http
      .expectOne(`${base}/connections`)
      .flush({ code: 'SCM_ENCRYPTION_KEY_MISSING' }, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-scm-section-error')!.textContent).toContain(
      'errors.SCM_ENCRYPTION_KEY_MISSING',
    );
  });

  it('shows a retry when the connections cannot be loaded', async () => {
    await render(['SCRUM_MASTER']);
    http.expectOne(`${base}/connections`).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-scm-error')).toBeTruthy();
    query('kn-scm-retry')!.click();
    http.expectOne(`${base}/connections`).flush([]);
    await fixture.whenStable();
    http.expectOne(`${base}/repositories`).flush([]);
    http.expectOne(`${base}/settings`).flush(scmSettings());
    http.expectOne(`${base}/rules`).flush(scmRules());
  });
});
