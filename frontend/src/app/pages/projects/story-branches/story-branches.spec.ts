// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { storyBranch } from '../../../core/scm/testing';
import { StoryBranches } from './story-branches';

describe('StoryBranches', () => {
  let fixture: ComponentFixture<StoryBranches>;
  let http: HttpTestingController;
  let toasts: { text: string; appearance: string }[];
  let created: number;
  const url = '/api/v1/projects/5/stories/10/scm/branches';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const text = (testid: string) => query(testid)?.textContent?.replace(/\s+/g, ' ').trim();

  beforeEach(async () => {
    toasts = [];
    created = 0;
    await TestBed.configureTestingModule({
      imports: [
        StoryBranches,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: {
                SCM_FORGE_ACCESS_DENIED: 'Token refused.',
                SCM_NO_REPOSITORY: 'No repository.',
              },
              devLinks: {
                branches: {
                  status: { CREATED: 'Created', EXISTS: 'Already exists', FAILED: 'Failed' },
                  count: {
                    CREATEDOne: '{{ count }} branch created',
                    CREATEDOther: '{{ count }} branches created',
                    EXISTSOne: '{{ count }} already existed',
                    EXISTSOther: '{{ count }} already existed',
                    FAILEDOne: '{{ count }} failed',
                    FAILEDOther: '{{ count }} failed',
                  },
                },
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: TuiNotificationService,
          useValue: {
            open: (text: string, options: { appearance: string }) => {
              toasts.push({ text, appearance: options.appearance });
              return of(undefined);
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoryBranches);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    fixture.componentInstance.created.subscribe(() => created++);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function run() {
    query('kn-story-branches-create-button')!.click();
    await fixture.whenStable();
    return http.expectOne(url);
  }

  it('creates the branches and lists the outcome per repository', async () => {
    const request = await run();
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    request.flush([
      storyBranch(),
      storyBranch({
        repositoryId: 9,
        repositoryPath: 'acme/web',
        status: 'EXISTS',
        url: 'https://github.com/acme/web/tree/x',
      }),
      storyBranch({
        repositoryId: 11,
        repositoryPath: 'acme/api',
        status: 'FAILED',
        url: null,
        code: 'SCM_FORGE_ACCESS_DENIED',
      }),
    ]);
    await fixture.whenStable();

    expect(text('kn-story-branch-8-status')).toBe('Created');
    expect(query<HTMLAnchorElement>('kn-story-branch-8-name')!.href).toBe(
      'https://github.com/acme/kanop/tree/feature/KAN-42-add-the-login-form',
    );
    expect(query<HTMLAnchorElement>('kn-story-branch-8-name')!.rel).toBe('noopener noreferrer');
    expect(text('kn-story-branch-9-status')).toBe('Already exists');
    expect(text('kn-story-branch-9-repository')).toBe('acme/web');
    expect(text('kn-story-branch-11-status')).toBe('Failed');
    expect(query('kn-story-branch-11-name')!.tagName).toBe('SPAN');
    expect(text('kn-story-branch-11-reason')).toBe('Token refused.');
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-testid="kn-story-branches-results"] > li',
      ),
    ).map((row) => row.getAttribute('data-testid'));
    // Same order as the Branches list of the Development tab: by repository path.
    expect(rows).toEqual(['kn-story-branch-11', 'kn-story-branch-8', 'kn-story-branch-9']);
    expect(toasts).toEqual([
      { text: '1 branch created, 1 already existed, 1 failed', appearance: 'warning' },
    ]);
    expect(created).toBe(1);
  });

  it('does not refresh the links when every repository failed', async () => {
    (await run()).flush([storyBranch({ status: 'FAILED', code: null, url: null })]);
    await fixture.whenStable();
    expect(toasts[0].appearance).toBe('negative');
    expect(text('kn-story-branch-8-reason')).toBe('errors.UNKNOWN');
    expect(created).toBe(0);
  });

  it('shows a refused request as a toast', async () => {
    (await run()).flush({ code: 'SCM_NO_REPOSITORY' }, { status: 422, statusText: 'x' });
    await fixture.whenStable();
    expect(toasts).toEqual([{ text: 'No repository.', appearance: 'negative' }]);
    expect(query('kn-story-branches-results')).toBeNull();
  });

  it('forgets the outcome when another story is shown', async () => {
    (await run()).flush([storyBranch()]);
    await fixture.whenStable();
    expect(query('kn-story-branches-results')).toBeTruthy();
    fixture.componentRef.setInput('storyId', 11);
    await fixture.whenStable();
    expect(query('kn-story-branches-results')).toBeNull();
  });

  it('runs once at a time when called from the menu', async () => {
    fixture.componentInstance.create();
    fixture.componentInstance.create();
    await fixture.whenStable();
    http.expectOne(url).flush([]);
  });
});
