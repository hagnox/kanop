// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { team, teamUser } from '../../../core/team/testing';
import { ProjectImportPreview } from '../../../model/project-import';
import { ProjectImport } from './project-import';

const preview = (patch: Partial<ProjectImportPreview> = {}): ProjectImportPreview => ({
  importId: 'abc',
  source: 'KANOP',
  sourceVersion: '1',
  project: { pkey: 'KAN', name: 'Kanop', type: 'SCRUM', privateProject: true, teamName: 'Hagnox' },
  keyTaken: false,
  counts: {
    releases: 1,
    sprints: 2,
    features: 1,
    actors: 0,
    stories: 5,
    tasks: 3,
    acceptanceTests: 1,
    docPages: 0,
    comments: 2,
    attachments: 1,
  },
  users: [
    {
      fileUserId: 7,
      username: 'tm',
      firstName: 'Tom',
      lastName: 'Member',
      email: 'tm@x.io',
      teamRole: 'TEAM_MEMBER',
      projectRoles: [],
      proposedUser: { id: 3, username: 'tm', firstName: 'Tom', lastName: 'Member' },
    },
    {
      fileUserId: 8,
      username: 'gone',
      firstName: 'Gone',
      lastName: 'User',
      email: null,
      teamRole: null,
      projectRoles: ['STAKEHOLDER'],
      proposedUser: null,
    },
  ],
  warnings: [{ code: 'ARCHIVED', params: {}, text: 'Archived project' }],
  errors: [],
  ...patch,
});

describe('ProjectImport', () => {
  let fixture: ComponentFixture<ProjectImport>;
  let http: HttpTestingController;
  let router: Router;
  const notify = vi.fn(() => of(undefined));

  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const choose = async (file: File) => {
    (
      fixture.componentInstance as unknown as { file: { setValue(value: File): void } }
    ).file.setValue(file);
    await fixture.whenStable();
  };
  const uploaded = async (answer: ProjectImportPreview) => {
    await choose(new File(['zip'], 'kan.zip', { type: 'application/zip' }));
    http.expectOne({ method: 'POST', url: '/api/v1/project-imports' }).flush(answer);
    await fixture.whenStable();
  };
  const submit = async () => {
    el('kn-project-import-submit-button')!.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProjectImport,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { PROJECT_KEY_TAKEN: 'taken', IMPORT_CORRUPTED: 'not an export' },
              projects: {
                import: {
                  keyChanged: 'Pages keep the key {{ key }}',
                  issues: { ARCHIVED: 'Comes back open' },
                },
              },
              validation: { required: 'required' },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'alice',
      email: 'a@x.io',
      firstName: 'Alice',
      lastName: 'Doe',
      admin: false,
    });
    fixture = TestBed.createComponent(ProjectImport);
    await fixture.whenStable();
    http
      .expectOne('/api/v1/teams')
      .flush([team({ id: 5, name: 'Mine', owner: teamUser(1, 'alice') })]);
    await fixture.whenStable();
  });

  it('starts with the file step and shows why an upload is refused', async () => {
    expect(el('kn-project-import-file-input')).toBeTruthy();
    await choose(new File(['x'], 'kan.zip'));
    http
      .expectOne('/api/v1/project-imports')
      .flush(
        { code: 'IMPORT_CORRUPTED', message: 'The file is not a zip archive' },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();
    expect(el('kn-project-import-upload-error')!.textContent).toContain('kan.zip');
    expect(el('kn-project-import-upload-error')!.textContent).toContain('not an export');
    expect(el('kn-project-import-upload-detail')!.textContent).toContain('not a zip archive');
    expect(el('kn-project-import-file-input')).toBeTruthy();
  });

  it('previews the file and creates the project with the chosen people', async () => {
    await uploaded(preview());
    expect(el<HTMLInputElement>('kn-project-import-pkey-input')!.value).toBe('KAN');
    expect(el<HTMLInputElement>('kn-project-import-name-input')!.value).toBe('Kanop');
    expect(el('kn-project-import-count-stories')!.textContent).toContain('5');
    expect(el('kn-project-import-warnings')!.textContent).toContain('Comes back open');
    expect(el('kn-import-people-nobody-8')).toBeTruthy();

    const key = el<HTMLInputElement>('kn-project-import-pkey-input')!;
    key.value = 'kan2';
    key.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await submit();
    const req = http.expectOne({ method: 'POST', url: '/api/v1/project-imports/abc' });
    expect(req.request.body).toEqual({
      pkey: 'KAN2',
      name: 'Kanop',
      users: [
        { fileUserId: 7, userId: 3 },
        { fileUserId: 8, userId: null },
      ],
    });
    req.flush({ id: 9, pkey: 'KAN2', name: 'Kanop' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(router.navigate).toHaveBeenCalledWith(['/projects', 'KAN2']);
    expect(notify).toHaveBeenCalledWith('projects.import.done', { appearance: 'positive' });
    fixture.destroy();
    http.expectNone('/api/v1/project-imports/abc');
  });

  it('marks a taken key at once and again when the server refuses it', async () => {
    await uploaded(preview({ keyTaken: true }));
    expect(el('kn-project-import-pkey-error')!.textContent).toContain('taken');
    await submit();
    http
      .expectOne('/api/v1/project-imports/abc')
      .flush({ code: 'PROJECT_KEY_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-project-import-pkey-error')!.textContent).toContain('taken');
  });

  it('sends the chosen team', async () => {
    await uploaded(preview());
    (
      fixture.componentInstance as unknown as {
        form: { controls: { team: { setValue(value: number): void } } };
      }
    ).form.controls.team.setValue(5);
    await fixture.whenStable();
    expect(el('kn-project-import-team-description')!.textContent).toContain('existingTeamHint');
    await submit();
    const req = http.expectOne('/api/v1/project-imports/abc');
    expect(req.request.body.teamId).toBe(5);
    req.flush({ id: 9, pkey: 'KAN', name: 'Kanop' });
  });

  it('lists the errors of a file that cannot be imported, without the form', async () => {
    await uploaded(
      preview({
        users: [],
        warnings: [],
        errors: [{ code: 'TAG_COLOR', params: { path: 'tags[0]' }, text: 'tags[0].color: bad' }],
      }),
    );
    expect(el('kn-project-import-errors')!.textContent).toContain('tags[0].color: bad');
    expect(el('kn-project-import-form')).toBeNull();
    el('kn-project-import-restart-button')!.click();
    await fixture.whenStable();
    expect(http.expectOne('/api/v1/project-imports/abc').request.method).toBe('DELETE');
    expect(el('kn-project-import-file-input')).toBeTruthy();
  });

  it('drops the uploaded file when the page is left before the creation', async () => {
    await uploaded(preview());
    fixture.destroy();
    expect(http.expectOne('/api/v1/project-imports/abc').request.method).toBe('DELETE');
  });
  it('shows the errors of a file without a project block', async () => {
    await uploaded(
      preview({
        project: null,
        users: [],
        warnings: [],
        errors: [
          {
            code: 'INVALID_VALUE',
            params: { path: 'project', rule: 'required', check: 'REQUIRED' },
            text: 'project: must not be null',
          },
        ],
      }),
    );
    expect(el('kn-project-import-errors')!.textContent).toContain('project: must not be null');
  });

  it('warns that the pages keep the key of the file when another key is chosen', async () => {
    await uploaded(preview({ counts: { ...preview().counts, docPages: 2 } }));
    expect(el('kn-project-import-key-changed')).toBeNull();
    const key = el<HTMLInputElement>('kn-project-import-pkey-input')!;
    key.value = 'kan2';
    key.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el('kn-project-import-key-changed')!.textContent).toContain('Pages keep the key KAN');
  });

  it('says nothing about the key of a file without pages', async () => {
    await uploaded(preview());
    const key = el<HTMLInputElement>('kn-project-import-pkey-input')!;
    key.value = 'kan2';
    key.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el('kn-project-import-key-changed')).toBeNull();
  });

  it('drops a file whose upload ends after the page was left', async () => {
    await choose(new File(['zip'], 'kan.zip', { type: 'application/zip' }));
    const upload = http.expectOne({ method: 'POST', url: '/api/v1/project-imports' });
    fixture.destroy();
    upload.flush(preview());
    expect(http.expectOne('/api/v1/project-imports/abc').request.method).toBe('DELETE');
  });

  it('keeps cancel and restart disabled while the project is created', async () => {
    await uploaded(preview());
    await submit();
    expect(el<HTMLButtonElement>('kn-project-import-cancel-button')!.disabled).toBe(true);
    expect(el<HTMLButtonElement>('kn-project-import-restart-button')!.disabled).toBe(true);
    http.expectOne('/api/v1/project-imports/abc').flush({ id: 9, pkey: 'KAN', name: 'Kanop' });
  });

  it('goes back to the file step when the import has expired', async () => {
    await uploaded(preview());
    await submit();
    http
      .expectOne({ method: 'POST', url: '/api/v1/project-imports/abc' })
      .flush({ code: 'IMPORT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    http.expectOne({ method: 'DELETE', url: '/api/v1/project-imports/abc' }).flush(null);
    expect(el('kn-project-import-file-input')).toBeTruthy();
  });
});
