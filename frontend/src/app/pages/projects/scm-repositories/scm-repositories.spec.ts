// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { connection, repository } from '../../../core/scm/testing';
import { ScmConnection, ScmRepository } from '../../../model/scm';
import { ScmRepositories } from './scm-repositories';

describe('ScmRepositories', () => {
  let fixture: ComponentFixture<ScmRepositories>;
  let http: HttpTestingController;
  let sectionErrors: string[];
  const base = '/api/v1/projects/5/scm/repositories';
  const confirm = vi.fn(() => of(true));
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(
    editable: boolean,
    repositories: ScmRepository[] = [repository()],
    connections: ScmConnection[] = [connection()],
    issueSyncApp = false,
  ) {
    await TestBed.configureTestingModule({
      imports: [
        ScmRepositories,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { errors: { SCM_FORGE_REPOSITORY_NOT_FOUND: 'Unknown path.' } },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    sectionErrors = [];
    fixture = TestBed.createComponent(ScmRepositories);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('connections', connections);
    fixture.componentRef.setInput('editable', editable);
    fixture.componentRef.setInput('issueSyncApp', issueSyncApp);
    fixture.componentInstance.sectionError.subscribe((code) => sectionErrors.push(code));
    await fixture.whenStable();
    http.expectOne(base).flush(repositories);
    await fixture.whenStable();
  }
  const link = async (path: string) => {
    const input = query<HTMLInputElement>('kn-scm-link-path-input')!;
    input.value = path;
    input.dispatchEvent(new Event('input'));
    query<HTMLFormElement>('kn-scm-link-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('lists the linked repositories with an external link', async () => {
    await render(true);
    const path = query<HTMLAnchorElement>('kn-scm-repository-8-path')!;
    expect(path.textContent).toContain('acme/kanop');
    expect(path.target).toBe('_blank');
    expect(path.rel).toBe('noopener noreferrer');
  });

  it('shows the empty state', async () => {
    await render(true, []);
    expect(query('kn-scm-repositories-empty')!.textContent).toContain('emptyEditable');
  });

  it('is read only: no link form and no unlink button', async () => {
    await render(false);
    expect(query('kn-scm-link-form')).toBeNull();
    expect(query('kn-scm-repository-8-unlink')).toBeNull();
    expect(query('kn-scm-repository-8-path')).toBeTruthy();
  });

  it('asks for a connection first when there is none', async () => {
    await render(true, [], []);
    expect(query('kn-scm-link-needs-connection')).toBeTruthy();
    expect(query('kn-scm-link-form')).toBeNull();
  });

  it('links with the only connection preselected and the trimmed path', async () => {
    await render(true, []);
    await link(' acme/new ');
    const request = http.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ connectionId: 3, fullPath: 'acme/new' });
    request.flush(repository({ id: 9, fullPath: 'acme/new' }));
    await fixture.whenStable();
    http.expectOne(base).flush([repository({ id: 9, fullPath: 'acme/new' })]);
    await fixture.whenStable();
    expect(query('kn-scm-repository-9-path')).toBeTruthy();
  });

  it('requires a path', async () => {
    await render(true, []);
    await link('');
    http.expectNone(base);
    expect(query('kn-scm-link-path-error')!.textContent).toContain('validation.required');
  });

  it('puts a forge "not found" on the path field', async () => {
    await render(true, []);
    await link('acme/missing');
    http
      .expectOne(base)
      .flush({ code: 'SCM_FORGE_REPOSITORY_NOT_FOUND' }, { status: 422, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-scm-link-path-error')!.textContent).toContain('Unknown path.');
  });

  it('reports a missing encryption key to the section', async () => {
    await render(true, []);
    await link('acme/new');
    http
      .expectOne(base)
      .flush({ code: 'SCM_ENCRYPTION_KEY_MISSING' }, { status: 503, statusText: 'x' });
    expect(sectionErrors).toEqual(['SCM_ENCRYPTION_KEY_MISSING']);
  });

  it('unlinks after confirmation', async () => {
    await render(true);
    query('kn-scm-repository-8-unlink')!.click();
    expect(confirm).toHaveBeenCalled();
    const request = http.expectOne(`${base}/8`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await fixture.whenStable();
    http.expectOne(base).flush([]);
    await fixture.whenStable();
    expect(query('kn-scm-repositories-empty')).toBeTruthy();
  });

  describe('issue sync', () => {
    const synced = repository({
      issueSync: {
        by: { id: 2, username: 'pat', firstName: 'Pat', lastName: 'Owner' },
        since: '2026-11-20T09:00:00Z',
      },
    });
    const sync = () => `${base}/8/issue-sync`;
    const toggle = async () => {
      query<HTMLInputElement>('kn-scm-repository-8-issue-sync')!.click();
      await fixture.whenStable();
    };

    it('has no switch while the app is off', async () => {
      await render(true, [synced], [connection()], false);
      expect(query('kn-scm-repository-8-issue-sync')).toBeNull();
      expect(query('kn-scm-repository-8-issue-sync-badge')).toBeNull();
    });

    it('has no switch for a Bitbucket Cloud repository', async () => {
      await render(true, [repository({ type: 'BITBUCKET_CLOUD' })], [connection()], true);
      expect(query('kn-scm-repository-8-issue-sync')).toBeNull();
    });

    it('turns the sync on', async () => {
      await render(true, [repository()], [connection()], true);
      expect(query<HTMLInputElement>('kn-scm-repository-8-issue-sync')!.checked).toBe(false);
      await toggle();
      const request = http.expectOne(sync());
      expect(request.request.method).toBe('PUT');
      request.flush(synced);
      await fixture.whenStable();
      expect(query<HTMLInputElement>('kn-scm-repository-8-issue-sync')!.checked).toBe(true);
    });

    it('turns the sync off', async () => {
      await render(true, [synced], [connection()], true);
      expect(query<HTMLInputElement>('kn-scm-repository-8-issue-sync')!.checked).toBe(true);
      await toggle();
      const request = http.expectOne(sync());
      expect(request.request.method).toBe('DELETE');
      request.flush(repository());
      await fixture.whenStable();
      expect(query<HTMLInputElement>('kn-scm-repository-8-issue-sync')!.checked).toBe(false);
    });

    it('reloads the rows when the server refuses', async () => {
      await render(true, [repository()], [connection()], true);
      await toggle();
      http.expectOne(sync()).flush({ code: 'APP_DISABLED' }, { status: 409, statusText: 'x' });
      await fixture.whenStable();
      http.expectOne(base).flush([repository()]);
      await fixture.whenStable();
      expect(query<HTMLInputElement>('kn-scm-repository-8-issue-sync')!.checked).toBe(false);
    });

    it('shows a badge to readers of a synced repository', async () => {
      await render(false, [synced], [], true);
      expect(query('kn-scm-repository-8-issue-sync')).toBeNull();
      expect(query('kn-scm-repository-8-issue-sync-badge')!.textContent).toContain('issueSynced');
    });
  });

  it('shows a retry when loading fails', async () => {
    await TestBed.configureTestingModule({
      imports: [
        ScmRepositories,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScmRepositories);
    fixture.componentRef.setInput('projectId', 5);
    await fixture.whenStable();
    http.expectOne(base).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-scm-repositories-error')).toBeTruthy();
    query('kn-scm-repositories-retry')!.click();
    http.expectOne(base).flush([]);
  });
});
