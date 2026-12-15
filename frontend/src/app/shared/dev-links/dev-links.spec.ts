// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Auth } from '../../core/auth/auth';
import { task } from '../../core/backlog/testing';
import { ProjectContext } from '../../core/project/project-context';
import { devLink, scmSettings } from '../../core/scm/testing';
import { DevLink, ScmSettings } from '../../model/scm';
import { ProjectRole } from '../../model/project';
import { DevLinks } from './dev-links';

describe('DevLinks', () => {
  let fixture: ComponentFixture<DevLinks>;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const text = (testid: string) => query(testid)?.textContent?.replace(/\s+/g, ' ').trim();

  async function render(kind: 'STORY' | 'TASK', roles: ProjectRole[] = ['SCRUM_MASTER']) {
    await TestBed.configureTestingModule({
      imports: [
        DevLinks,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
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
    TestBed.inject(ProjectContext).set({
      id: 5,
      pkey: 'KAN',
      name: 'Kanop',
      description: null,
      startDate: null,
      endDate: null,
      privateProject: false,
      archived: false,
      planningPoker: 'FIBONACCI',
      owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
      myRoles: roles,
      owned: false,
      team: { id: 1, name: 'Team' },
    });
    fixture = TestBed.createComponent(DevLinks);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('itemId', kind === 'STORY' ? 10 : 21);
    fixture.componentRef.setInput('uid', 12);
    await fixture.whenStable();
  }
  const linksUrl = (kind: 'STORY' | 'TASK') =>
    kind === 'STORY' ? `${base}/scm/stories/10/dev-links` : `${base}/scm/tasks/21/dev-links`;
  const answer = async (
    kind: 'STORY' | 'TASK',
    links: DevLink[],
    settings: ScmSettings = scmSettings(),
  ) => {
    http.expectOne(linksUrl(kind)).flush(links);
    await fixture.whenStable();
    const request = http.match(`${base}/scm/settings`);
    request.forEach((call) => call.flush(settings));
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('shows a loading state first', async () => {
    await render('STORY');
    expect(query('kn-dev-links-loading')).toBeTruthy();
    await answer('STORY', []);
  });

  it('groups links as branches, reviews, commits, each with its count', async () => {
    await render('STORY');
    await answer('STORY', [
      devLink({ id: 1, kind: 'COMMIT' }),
      devLink({ id: 2, kind: 'REVIEW', externalKey: '7', state: 'MERGED', title: 'KAN-12 login' }),
      devLink({ id: 3, kind: 'BRANCH', externalKey: 'feature/KAN-12-login' }),
      devLink({ id: 4, kind: 'COMMIT', externalKey: 'ffffffffffff' }),
    ]);
    const groups = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-testid^="kn-dev-links-group-"]',
      ),
    ).map((group) => group.getAttribute('data-testid'));
    expect(groups).toEqual([
      'kn-dev-links-group-BRANCH',
      'kn-dev-links-group-REVIEW',
      'kn-dev-links-group-COMMIT',
    ]);
    expect(
      query('kn-dev-links-group-COMMIT')!.querySelectorAll(
        '[data-testid^="kn-dev-link-"][data-testid$="-key"]',
      ),
    ).toHaveLength(2);
    expect(text('kn-dev-link-1-key')).toBe('a1b2c3d');
    expect(text('kn-dev-link-2-key')).toBe('#7');
  });

  it('shows a branch name once, without the title that repeats it', async () => {
    await render('STORY');
    const name = 'feature/KAN-12-a-rather-long-branch-name';
    await answer('STORY', [devLink({ id: 3, kind: 'BRANCH', externalKey: name, title: name })]);
    expect(text('kn-dev-link-3-key')).toBe(name);
    expect(query('kn-dev-link-3-title')).toBeNull();
  });

  it('badges a review with its state', async () => {
    await render('STORY');
    await answer('STORY', [
      devLink({ id: 2, kind: 'REVIEW', externalKey: '7', state: 'MERGED' }),
      devLink({ id: 5, kind: 'REVIEW', externalKey: '8', state: 'OPEN' }),
      devLink({ id: 6, kind: 'REVIEW', externalKey: '9', state: 'CLOSED' }),
    ]);
    expect(text('kn-dev-link-2-state')).toContain('devLinks.state.MERGED');
    expect(text('kn-dev-link-5-state')).toContain('devLinks.state.OPEN');
    expect(text('kn-dev-link-6-state')).toContain('devLinks.state.CLOSED');
    expect(query('kn-dev-link-1-state')).toBeNull();
  });

  it('shows the repository, the forge, a relative date and an external link', async () => {
    await render('STORY');
    await answer('STORY', [devLink({ id: 1 })]);
    expect(text('kn-dev-link-1-repository')).toBe('acme/kanop');
    expect(query('kn-dev-link-1-forge')!.getAttribute('aria-label')).toContain('scm.type.GITHUB');
    expect(query('kn-dev-link-1-date')!.textContent).toContain('3 hours ago');
    const open = query<HTMLAnchorElement>('kn-dev-link-1-open')!;
    expect(open.href).toBe('https://github.com/acme/kanop/commit/a1b2c3d4e5f6a7b8');
    expect(open.target).toBe('_blank');
    expect(open.rel).toBe('noopener noreferrer');
  });

  it('badges the CI result of a commit and of a review, linked when the address is http(s)', async () => {
    await render('STORY');
    await answer('STORY', [
      devLink({ id: 1, ci: { status: 'SUCCESS', url: 'https://ci.example.test/1' } }),
      devLink({
        id: 2,
        kind: 'REVIEW',
        externalKey: '7',
        state: 'OPEN',
        ci: { status: 'FAILED', url: 'javascript:alert(1)' },
      }),
      devLink({ id: 3, externalKey: 'ffffffffffff', ci: null }),
    ]);
    const passed = query<HTMLAnchorElement>('kn-dev-link-1-ci')!;
    expect(passed.tagName).toBe('A');
    expect(passed.textContent).toContain('devLinks.ci.SUCCESS');
    expect(passed.href).toBe('https://ci.example.test/1');
    expect(passed.rel).toBe('noopener noreferrer');
    const failed = query('kn-dev-link-2-ci')!;
    expect(failed.tagName).toBe('SPAN');
    expect(failed.textContent).toContain('devLinks.ci.FAILED');
    expect(query('kn-dev-link-3-ci')).toBeNull();
  });

  it('never makes a link of a non-http address', async () => {
    await render('STORY');
    await answer('STORY', [devLink({ id: 1, url: 'javascript:alert(1)' })]);
    expect(query('kn-dev-link-1-open')).toBeNull();
  });

  it('shows the Kanop user of the author, else the plain name', async () => {
    await render('STORY');
    await answer('STORY', [
      devLink({
        id: 1,
        author: { id: 3, username: 'jd', firstName: 'Jane', lastName: 'Doe' },
        authorName: 'jdoe',
      }),
      devLink({ id: 2, author: null, authorName: 'Outside Dev' }),
      devLink({ id: 3, author: null, authorName: null }),
    ]);
    expect(text('kn-dev-link-1-author')).toBe('Jane Doe');
    expect(query('kn-dev-link-1-author')!.querySelector('[tuiavatar]')).toBeTruthy();
    expect(text('kn-dev-link-2-author')).toBe('Outside Dev');
    expect(query('kn-dev-link-2-author')!.querySelector('[tuiavatar]')).toBeNull();
    expect(query('kn-dev-link-3-author')).toBeNull();
  });

  it('marks the links of an author who is not a matched member as unverified', async () => {
    await render('STORY');
    await answer('STORY', [
      devLink({
        id: 1,
        author: { id: 3, username: 'jd', firstName: 'Jane', lastName: 'Doe' },
        verified: true,
      }),
      devLink({ id: 2, author: null, authorName: 'Outside Dev', verified: false }),
      devLink({
        id: 3,
        kind: 'BRANCH',
        externalKey: 'feature/KAN-12',
        author: null,
        authorName: null,
      }),
    ]);
    expect(query('kn-dev-link-1-unverified')).toBeNull();
    const badge = query('kn-dev-link-2-unverified')!;
    expect(badge.textContent).toContain('devLinks.unverified');
    expect(badge.querySelector('.kn-visually-hidden')!.textContent).toContain(
      'devLinks.unverifiedHint',
    );
    expect(query('kn-dev-link-3-unverified')).toBeTruthy();
  });

  it('tags the links of a story task with the task reference', async () => {
    await render('STORY');
    http
      .expectOne(linksUrl('STORY'))
      .flush([devLink({ id: 1 }), devLink({ id: 2, storyId: null, taskId: 21 })]);
    await fixture.whenStable();
    http.expectOne(`${base}/stories/10/tasks`).flush([task({ id: 21, uid: 7, storyId: 10 })]);
    http.expectOne(`${base}/scm/settings`).flush(scmSettings({ effectivePrefix: 'KAN' }));
    await fixture.whenStable();
    expect(text('kn-dev-link-2-task')).toBe('KAN-T7');
    expect(query('kn-dev-link-1-task')).toBeNull();
  });

  it('does not list the tasks of a story without task links', async () => {
    await render('STORY');
    await answer('STORY', [devLink({ id: 1 })]);
    http.expectNone(`${base}/stories/10/tasks`);
  });

  it('explains the empty state with the story reference from the settings patterns', async () => {
    await render('STORY');
    await answer('STORY', [], scmSettings({ effectivePrefix: 'APP', storyPattern: 'US-{uid}' }));
    expect(text('kn-dev-links-empty')).toContain('devLinks.emptyStory');
    expect(text('kn-dev-links-empty-reference')).toContain('US-12');
  });

  it('shows the task reference in the empty state of a task', async () => {
    await render('TASK');
    await answer('TASK', []);
    expect(text('kn-dev-links-empty')).toContain('devLinks.emptyTask');
    expect(text('kn-dev-links-empty-reference')).toContain('KAN-T12');
  });

  it('falls back to the default reference for a member who cannot read the settings', async () => {
    await render('STORY', ['TEAM_MEMBER']);
    http.expectOne(linksUrl('STORY')).flush([]);
    await fixture.whenStable();
    http.expectNone(`${base}/scm/settings`);
    expect(text('kn-dev-links-empty-reference')).toContain('KAN-12');
  });

  it('falls back to the default reference when the settings cannot be read', async () => {
    await render('STORY');
    http.expectOne(linksUrl('STORY')).flush([]);
    await fixture.whenStable();
    http.expectOne(`${base}/scm/settings`).flush(null, { status: 403, statusText: 'x' });
    await fixture.whenStable();
    expect(text('kn-dev-links-empty-reference')).toContain('KAN-12');
  });

  it('shows an error with a retry', async () => {
    await render('TASK');
    http.expectOne(linksUrl('TASK')).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-dev-links-error')).toBeTruthy();
    query('kn-dev-links-retry')!.click();
    await answer('TASK', [devLink({ id: 1, storyId: null, taskId: 21 })]);
    expect(query('kn-dev-link-1')).toBeTruthy();
  });
});
