// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { feature, story } from '../../../core/backlog/testing';
import { flushMembers } from '../../../core/project/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Actor } from '../../../model/actor';
import { Project, ProjectRole } from '../../../model/project';
import { ProjectBacklog, totalEffort } from './project-backlog';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { flushRepositories } from '../../../core/scm/testing';
import { flushFollowers } from '../../../core/followers/testing';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { Feature, Story } from '../../../model/backlog';
import { SavedFilterApi } from '../../../core/backlog/saved-filter-api';

const user = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin: false };

function project(roles: ProjectRole[], overrides: Partial<Project> = {}): Project {
  return {
    id: 5,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: roles,
    owned: false,
    team: { id: 1, name: 'Team' },
    ...overrides,
  };
}

describe('ProjectBacklog', () => {
  let fixture: ComponentFixture<ProjectBacklog>;
  let http: HttpTestingController;
  let context: ProjectContext;
  let events: FakeEvents;
  const notify = vi.fn(() => of(undefined));
  let actorList: Actor[] = [];

  const el = (): HTMLElement => fixture.nativeElement;
  const query = (testid: string): HTMLElement | null =>
    el().querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    notify.mockClear();
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ProjectBacklog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: TuiNotificationService, useValue: { open: notify } },
        provideFakeEvents(events),
        // The saved filters have their own spec: here they only must not hold the fixture unstable.
        { provide: SavedFilterApi, useValue: { list: () => of([]) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    context = TestBed.inject(ProjectContext);
    TestBed.inject(Auth).me.set(user);
  });

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    flushFollowers(http);
    flushRepositories(http);
    flushMembers(http);
    http.verify();
  });

  async function start(roles: ProjectRole[], overrides: Partial<Project> = {}) {
    context.set(project(roles, overrides));
    fixture = TestBed.createComponent(ProjectBacklog);
    await fixture.whenStable();
  }

  /** Answers the open read of the windows; returns how many requests of older reads were cancelled. */
  function flushLists(
    sandbox = [story()],
    backlog = [story({ id: 11, uid: 2, state: 'ACCEPTED' })],
    done = [story({ id: 12, uid: 3, state: 'DONE' })],
  ): number {
    const all = http.match(
      (r) =>
        r.method === 'GET' &&
        (r.url === '/api/v1/projects/5/stories' ||
          r.url === '/api/v1/projects/5/features' ||
          r.url === '/api/v1/projects/5/actors'),
    );
    const open = all.filter((request) => !request.cancelled);
    const requests = open.filter((r) => r.request.url.endsWith('/stories'));
    const keys = requests.map(
      (r) => r.request.params.get('bucket') ?? r.request.params.get('state') ?? 'ALL',
    );
    expect([...keys].sort()).toEqual(['ALL', 'BACKLOG', 'DONE', 'SANDBOX']);
    const lists: Record<string, ReturnType<typeof story>[]> = {
      SANDBOX: sandbox,
      BACKLOG: backlog,
      DONE: done,
      ALL: [...sandbox, ...backlog, ...done],
    };
    requests.forEach((request, index) => request.flush(lists[keys[index]]));
    const features = open.filter((r) => r.request.url.endsWith('/features'));
    expect(features).toHaveLength(1);
    features[0].flush([feature()]);
    const actors = open.filter((r) => r.request.url.endsWith('/actors'));
    expect(actors).toHaveLength(1);
    actors[0].flush(actorList);
    return all.length - open.length;
  }

  it('shows the loading skeleton, then the sandbox rows', async () => {
    await start(['PRODUCT_OWNER']);
    expect(query('kn-project-backlog-loading')).toBeTruthy();
    flushLists();
    await fixture.whenStable();
    expect(query('kn-project-backlog-loading')).toBeNull();
    expect(query('kn-story-row-1')).toBeTruthy();
    expect(query('kn-project-backlog-create-story-button')).toBeTruthy();
  });

  it('switches to the backlog, done and all views, reordering only the ranked ones', async () => {
    await start(['PRODUCT_OWNER']);
    flushLists();
    await fixture.whenStable();
    (query('kn-project-backlog-view-backlog') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(query('kn-story-row-2')).toBeTruthy();
    (query('kn-project-backlog-view-done') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(query('kn-story-row-3')).toBeTruthy();
    expect(query('kn-story-row-3-up')).toBeNull();
    expect(query('kn-project-backlog-view-all')?.textContent).toContain('(3)');
    (query('kn-project-backlog-view-all') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el().querySelectorAll('[data-testid="kn-story-list-ALL"] li').length).toBe(3);
  });

  it('switches the note display mode', async () => {
    await start(['PRODUCT_OWNER']);
    flushLists();
    await fixture.whenStable();
    (query('kn-project-backlog-mode-list') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(query('kn-story-list-SANDBOX')?.classList).toContain('kn-note-grid-list');
    (query('kn-project-backlog-mode-small') as HTMLButtonElement).click();
    await fixture.whenStable();
  });

  it('shows an error with retry that reloads', async () => {
    await start(['TEAM_MEMBER']);
    for (const request of http.match(() => true)) {
      if (!request.cancelled) {
        request.flush({}, { status: 500, statusText: 'Server Error' });
      }
    }
    await fixture.whenStable();
    expect(query('kn-project-backlog-error')).toBeTruthy();
    (query('kn-project-backlog-retry-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    flushLists([], []);
    await fixture.whenStable();
    expect(query('kn-project-backlog-error')).toBeNull();
    expect(query('kn-story-list-SANDBOX-empty')).toBeTruthy();
  });

  it('is read only on an archived project with a notice and no create action', async () => {
    await start(['PRODUCT_OWNER'], { archived: true, owned: true });
    flushLists();
    await fixture.whenStable();
    expect(query('kn-project-backlog-archived-notice')).toBeTruthy();
    expect(query('kn-project-backlog-create-story-button')).toBeNull();
    expect(query('kn-story-row-1-up')).toBeNull();
  });

  it('offers the issue import to the Product Owner and the Scrum Master of an open project only', async () => {
    const menuItem = (testid: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
    for (const [roles, shown, archived] of [
      [['PRODUCT_OWNER'], true, false],
      [['SCRUM_MASTER'], true, false],
      [['TEAM_MEMBER'], false, false],
      [['STAKEHOLDER'], false, false],
      [['PRODUCT_OWNER'], false, true],
    ] as [ProjectRole[], boolean, boolean][]) {
      await start(roles, { archived });
      flushLists();
      await fixture.whenStable();
      mountPortals();
      query('kn-page-menu-button')!.click();
      await fixture.whenStable();
      await settlePortals();
      expect(!!menuItem('kn-project-backlog-import-issues-button')).toBe(shown);
      // Anyone who reads the backlog can print the cards of the view on screen.
      expect(menuItem('kn-project-backlog-print')?.getAttribute('href')).toBe(
        '/projects/KAN/backlog/print?view=sandbox',
      );
      fixture.destroy();
    }
  });

  it('optimistically reorders and calls the rank endpoint', async () => {
    await start(['PRODUCT_OWNER']);
    flushLists([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })], []);
    await fixture.whenStable();
    (query('kn-story-row-1-down') as HTMLButtonElement).click();
    await fixture.whenStable();
    const rank = http.expectOne('/api/v1/projects/5/stories/1/rank');
    expect(rank.request.body).toEqual({ rank: 2 });
    const ids = () =>
      Array.from(el().querySelectorAll('li')).map((li) => li.getAttribute('data-testid'));
    expect(ids()).toEqual(['kn-story-row-2', 'kn-story-row-1']);
    rank.flush([story({ id: 2, uid: 2, rank: 1 }), story({ id: 1, uid: 1, rank: 2 })]);
    await fixture.whenStable();
    expect(ids()).toEqual(['kn-story-row-2', 'kn-story-row-1']);
    expect(notify).toHaveBeenCalledWith('backlog.announce.moved', { appearance: 'positive' });
  });

  it('reloads the lists when a rank change fails', async () => {
    await start(['PRODUCT_OWNER']);
    flushLists([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })], []);
    await fixture.whenStable();
    (query('kn-story-row-1-down') as HTMLButtonElement).click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/stories/1/rank')
      .flush({ code: 'RANK_BREAKS_DEPENDENCY' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    flushLists([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })], []);
    await fixture.whenStable();
    const ids = Array.from(el().querySelectorAll('li')).map((li) => li.getAttribute('data-testid'));
    expect(ids).toEqual(['kn-story-row-1', 'kn-story-row-2']);
  });

  it('keeps write actions for an admin on an archived project, with an admin notice', async () => {
    TestBed.inject(Auth).me.set({ ...user, admin: true });
    await start([], { archived: true });
    flushLists([], []);
    await fixture.whenStable();
    expect(query('kn-project-backlog-archived-notice')?.textContent).toContain(
      'common.archivedAdminNotice',
    );
    expect(query('kn-project-backlog-create-story-button')).toBeTruthy();
  });

  it('filters by text, shows the total and disables reordering while filtered', async () => {
    await start(['PRODUCT_OWNER']);
    flushLists(
      [
        story({ id: 1, uid: 1, name: 'Upload documents', effort: 3 }),
        story({ id: 2, uid: 2, name: 'Email confirmation', effort: 5, type: 'DEFECT' }),
      ],
      [],
    );
    await fixture.whenStable();
    expect(query('kn-project-backlog-total')?.textContent).toContain('backlog.filter.total');
    expect(query('kn-story-row-1-up')).toBeTruthy();
    expect(query('kn-project-backlog-reorder-hint')).toBeNull();

    const search = query('kn-project-backlog-search-input') as HTMLInputElement;
    search.value = 'email';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(query('kn-story-row-1')).toBeNull();
    expect(query('kn-story-row-2')).toBeTruthy();
    expect(query('kn-story-row-2-up')).toBeNull();
    expect(query('kn-story-row-2-handle')).toBeNull();
    expect(query('kn-project-backlog-reorder-hint')?.closest('.filters')).toBeTruthy();

    search.value = 'KAN-1';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(query('kn-story-row-1')).toBeTruthy();
    expect(query('kn-story-row-2')).toBeNull();

    search.value = 'nothing like this';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(query('kn-project-backlog-no-match')).toBeTruthy();
    (query('kn-project-backlog-no-match-clear-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(query('kn-story-row-1')).toBeTruthy();
    expect(query('kn-story-row-2')).toBeTruthy();
    expect(query('kn-story-row-1-up')).toBeTruthy();
  });

  it('gives focus back to the move button after a keyboard reorder', async () => {
    await start(['PRODUCT_OWNER']);
    document.body.appendChild(el());
    flushLists([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 }), story({ id: 3, uid: 3 })], []);
    await fixture.whenStable();
    const down = query('kn-story-row-2-down') as HTMLButtonElement;
    down.focus();
    down.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement?.getAttribute('data-testid')).toBe('kn-story-row-2-up');
    http
      .expectOne('/api/v1/projects/5/stories/2/rank')
      .flush([story({ id: 1, uid: 1 }), story({ id: 3, uid: 3 }), story({ id: 2, uid: 2 })]);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement?.getAttribute('data-testid')).toBe('kn-story-row-2-up');
    el().remove();
  });

  describe('filters in the URL', () => {
    const stories = [
      story({ id: 1, uid: 1, name: 'Upload documents' }),
      story({ id: 2, uid: 2, name: 'Email confirmation', type: 'DEFECT' }),
    ];

    async function openAt(url: string): Promise<Router> {
      const router = TestBed.inject(Router);
      await router.navigateByUrl(url);
      await start(['PRODUCT_OWNER']);
      flushLists([], stories);
      await fixture.whenStable();
      return router;
    }

    it('opens the window and the filters a link names', async () => {
      const router = await openAt('/?view=backlog&type=DEFECT&other=x');
      expect(query('kn-project-backlog-view-backlog')?.getAttribute('aria-pressed')).toBe('true');
      expect(query('kn-story-row-1')).toBeNull();
      expect(query('kn-story-row-2')).toBeTruthy();
      expect(router.url).toBe('/?view=backlog&type=DEFECT&other=x');
    });

    it('writes the window and the filters into the URL, and leaves out the blank ones', async () => {
      const router = await openAt('/?other=x');
      expect(router.url).toBe('/?other=x');
      query('kn-project-backlog-view-backlog')!.click();
      const search = query('kn-project-backlog-search-input') as HTMLInputElement;
      search.value = 'email';
      search.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(router.url).toBe('/?other=x&view=backlog&q=email');

      search.value = '';
      search.dispatchEvent(new Event('input'));
      query('kn-project-backlog-view-sandbox')!.click();
      await fixture.whenStable();
      expect(router.url).toBe('/?other=x');
    });

    it('shows the tag and actor filters a link sets, even when the project has none', async () => {
      await openAt('/?view=backlog&tag=gone&actor=99');
      expect(query('kn-project-backlog-tag-filter')).toBeTruthy();
      expect(query('kn-project-backlog-actor-filter')).toBeTruthy();
      expect(query('kn-project-backlog-no-match')).toBeTruthy();
    });

    it('follows the URL when it changes from outside, as on Back', async () => {
      const router = await openAt('/?view=backlog');
      expect(query('kn-story-row-1')).toBeTruthy();
      await router.navigateByUrl('/?view=backlog&q=email');
      await fixture.whenStable();
      expect(query('kn-story-row-1')).toBeNull();
      expect(query('kn-story-row-2')).toBeTruthy();
      expect((query('kn-project-backlog-search-input') as HTMLInputElement).value).toBe('email');

      await router.navigateByUrl('/');
      await fixture.whenStable();
      expect(query('kn-project-backlog-view-sandbox')?.getAttribute('aria-pressed')).toBe('true');
      expect((query('kn-project-backlog-search-input') as HTMLInputElement).value).toBe('');
    });
  });

  describe('story link', () => {
    async function openLink(param: string): Promise<Router> {
      const router = TestBed.inject(Router);
      await router.navigateByUrl(`/?story=${param}&other=x`);
      await start(['TEAM_MEMBER']);
      mountPortals();
      flushLists();
      await fixture.whenStable();
      return router;
    }

    it('opens a story outside the loaded lists and drops the param on close', async () => {
      const router = await openLink('42');
      http
        .expectOne({ method: 'GET', url: '/api/v1/projects/5/stories/42' })
        .flush(story({ id: 42, uid: 7, state: 'DONE', name: 'Linked' }));
      await fixture.whenStable();
      await settlePortals();
      http.match('/api/v1/projects/5/stories/42/acceptance-tests').forEach((r) => r.flush([]));
      await settlePortals();
      expect(query('kn-story-detail-name')?.textContent).toBe('Linked');
      expect(router.url).toContain('story=42');
      expect(query('kn-project-backlog-view-done')?.getAttribute('aria-pressed')).toBe('true');
      expect(query('kn-story-row-3')).toBeTruthy();
      http.expectNone('/api/v1/projects/5/stories/42');

      query('kn-story-detail-close-button')!.click();
      await fixture.whenStable();
      await settlePortals();
      expect(router.url).toBe('/?other=x&view=done');
      expect(query('kn-story-detail')).toBeNull();
    });

    it('puts the story opened from the list in the URL', async () => {
      const router = await openLink('42');
      http
        .expectOne('/api/v1/projects/5/stories/42')
        .flush(story({ id: 42, uid: 7, state: 'SUGGESTED' }));
      await fixture.whenStable();
      await settlePortals();
      http.match('/api/v1/projects/5/stories/42/acceptance-tests').forEach((r) => r.flush([]));
      await settlePortals();
      expect(query('kn-story-row-1')).toBeTruthy();

      (query('kn-story-row-1-open') as HTMLButtonElement).click();
      await fixture.whenStable();
      await settlePortals();
      http.expectOne('/api/v1/projects/5/stories/10').flush(story());
      await settlePortals();
      http.match('/api/v1/projects/5/stories/10/acceptance-tests').forEach((r) => r.flush([]));
      expect(router.url).toBe('/?story=10&other=x');
      http.expectNone('/api/v1/projects/5/stories/10');
    });

    it('keeps the details tab in the URL', async () => {
      const router = await openLink('42&tab=comments');
      http
        .expectOne('/api/v1/projects/5/stories/42')
        .flush(story({ id: 42, uid: 7, state: 'SUGGESTED' }));
      await fixture.whenStable();
      await settlePortals();
      http.match('/api/v1/projects/5/stories/42/acceptance-tests').forEach((r) => r.flush([]));
      await settlePortals();
      expect(query('kn-story-detail-tab-panel-comments')?.hidden).toBe(false);
      query('kn-story-detail-tab-history')!.click();
      await fixture.whenStable();
      await settlePortals();
      http.match(() => true).forEach((r) => r.flush([]));
      expect(router.url).toBe('/?story=42&tab=history&other=x');
    });

    it('reports an unknown story and drops the param', async () => {
      const router = await openLink('99');
      http
        .expectOne('/api/v1/projects/5/stories/99')
        .flush({ code: 'STORY_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
      expect(router.url).toBe('/?other=x');
      expect(document.querySelector('[data-testid="kn-story-detail"]')).toBeNull();
    });

    it('rejects a malformed id without calling the server', async () => {
      const router = await openLink('abc');
      expect(notify).toHaveBeenCalledTimes(1);
      expect(router.url).toBe('/?other=x');
    });
  });

  describe('live updates', () => {
    const rows = (bucket: string): string[] =>
      Array.from(
        query(`kn-story-list-${bucket}`)?.querySelectorAll<HTMLElement>('li[data-testid]') ?? [],
        (row) => row.dataset['testid'] ?? '',
      );
    const storyEvent = (type: string, id: number, item: Story | null) =>
      kanopEvent<Story>(type, { projectId: 5, id, item, actorId: 2 });

    async function emit(...emitted: ReturnType<typeof kanopEvent>[]) {
      emitted.forEach((event) => events.emit(event));
      await fixture.whenStable();
    }

    async function startLive() {
      await start(['PRODUCT_OWNER']);
      flushLists(
        [story({ id: 10, uid: 1, rank: 1 })],
        [story({ id: 11, uid: 2, state: 'ACCEPTED', rank: 1 })],
      );
      await fixture.whenStable();
    }

    it('applies stories created, ranked, moved and deleted elsewhere, in rank order', async () => {
      await startLive();
      await emit(storyEvent('story.created', 20, story({ id: 20, uid: 4, rank: 2 })));
      expect(rows('SANDBOX')).toEqual(['kn-story-row-1', 'kn-story-row-4']);
      expect(query('kn-project-backlog-view-sandbox')?.textContent).toContain('(2)');

      await emit(storyEvent('story.ranked', 20, story({ id: 20, uid: 4, rank: 0 })));
      expect(rows('SANDBOX')).toEqual(['kn-story-row-4', 'kn-story-row-1']);

      await emit(
        storyEvent('story.moved', 10, story({ id: 10, uid: 1, state: 'ACCEPTED', rank: 2 })),
      );
      expect(rows('SANDBOX')).toEqual(['kn-story-row-4']);
      expect(query('kn-project-backlog-view-backlog')?.textContent).toContain('(2)');
      (query('kn-project-backlog-view-backlog') as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(rows('BACKLOG')).toEqual(['kn-story-row-2', 'kn-story-row-1']);

      await emit(storyEvent('story.deleted', 11, null));
      expect(rows('BACKLOG')).toEqual(['kn-story-row-1']);
      expect(query('kn-project-backlog-view-all')?.textContent).toContain('(3)');
    });

    it('keeps the active filters: a story that stops matching leaves the list', async () => {
      await startLive();
      const search = query('kn-project-backlog-search-input') as HTMLInputElement;
      search.value = 'login';
      search.dispatchEvent(new Event('input'));
      await emit(
        storyEvent('story.created', 20, story({ id: 20, uid: 4, rank: 2, name: 'Other' })),
      );
      expect(rows('SANDBOX')).toEqual(['kn-story-row-1']);
      await emit(storyEvent('story.updated', 10, story({ id: 10, uid: 1, name: 'Signup' })));
      expect(query('kn-project-backlog-no-match')).toBeTruthy();
      await emit(
        storyEvent('story.updated', 20, story({ id: 20, uid: 4, rank: 2, name: 'Login 2' })),
      );
      expect(rows('SANDBOX')).toEqual(['kn-story-row-4']);
    });

    it('applies a change received during the first load on top of its answer', async () => {
      await start(['PRODUCT_OWNER']);
      events.emit(storyEvent('story.created', 20, story({ id: 20, uid: 4, rank: 2 })));
      await fixture.whenStable();
      flushLists([story({ id: 10, uid: 1, rank: 1 })]);
      await fixture.whenStable();
      expect(rows('SANDBOX')).toEqual(['kn-story-row-1', 'kn-story-row-4']);
    });

    describe('overlapping reads', () => {
      const page = () =>
        fixture.componentInstance as unknown as {
          refresh(): void;
          moveStory(move: { story: Story; index: number }): void;
        };
      const first = story({ id: 10, uid: 1, rank: 1 });
      const second = story({ id: 20, uid: 4, rank: 2 });

      it('a new read cancels the one still running, so its older answer never lands', async () => {
        await startLive();
        await emit(kanopEvent('reset'));
        page().refresh();
        await fixture.whenStable();
        expect(flushLists([story({ id: 31, uid: 7 })])).toBe(6);
        await fixture.whenStable();
        expect(rows('SANDBOX')).toEqual(['kn-story-row-7']);
      });

      it('takes a rank answer as is when no read overlapped it', async () => {
        await start(['PRODUCT_OWNER']);
        flushLists([first, second]);
        await fixture.whenStable();
        page().moveStory({ story: second, index: 0 });
        http.expectOne('/api/v1/projects/5/stories/20/rank').flush([
          { ...second, rank: 1 },
          { ...first, rank: 2 },
        ]);
        await fixture.whenStable();
        expect(rows('SANDBOX')).toEqual(['kn-story-row-4', 'kn-story-row-1']);
        http.expectNone((r) => r.method === 'GET' && r.url === '/api/v1/projects/5/stories');
      });

      it('reads the windows again after a rank whose answer a running read may predate', async () => {
        await start(['PRODUCT_OWNER']);
        flushLists([first, second]);
        await fixture.whenStable();
        page().refresh();
        page().moveStory({ story: second, index: 0 });
        expect(flushLists([first, second])).toBe(0);
        http.expectOne('/api/v1/projects/5/stories/20/rank').flush([
          { ...second, rank: 1 },
          { ...first, rank: 2 },
        ]);
        await fixture.whenStable();
        flushLists([
          { ...second, rank: 1 },
          { ...first, rank: 2 },
        ]);
        await fixture.whenStable();
        expect(rows('SANDBOX')).toEqual(['kn-story-row-4', 'kn-story-row-1']);
      });
    });

    it('ignores the events of another project and refetches after a reset', async () => {
      await startLive();
      await emit(
        kanopEvent<Story>('story.created', {
          projectId: 6,
          id: 30,
          item: story({ id: 30, uid: 9 }),
        }),
      );
      expect(rows('SANDBOX')).toEqual(['kn-story-row-1']);
      await emit(kanopEvent('reset'));
      flushLists([story({ id: 10, uid: 1 }), story({ id: 31, uid: 7, rank: 2 })]);
      await fixture.whenStable();
      expect(query('kn-project-backlog-loading')).toBeNull();
      expect(rows('SANDBOX')).toEqual(['kn-story-row-1', 'kn-story-row-7']);
    });

    it('renames the feature of the notes when the feature changes elsewhere', async () => {
      await start(['PRODUCT_OWNER']);
      flushLists([story({ id: 10, uid: 1, featureId: 3 })]);
      await fixture.whenStable();
      await emit(
        kanopEvent<Feature>('feature.updated', {
          projectId: 5,
          id: 3,
          item: feature({ name: 'Single sign-on' }),
        }),
      );
      const row = query('kn-story-row-1');
      expect(row?.querySelector('[data-testid="kn-story-row-feature"]')?.textContent).toContain(
        'Single sign-on',
      );
    });
  });
});

describe('totalEffort', () => {
  const stories = [
    story({ id: 1, uid: 1, name: 'Alpha', featureId: 3, type: 'USER_STORY', effort: 2.5 }),
    story({
      id: 2,
      uid: 12,
      name: 'Beta',
      featureId: null,
      type: 'DEFECT',
      effort: null,
      tags: ['Java'],
    }),
  ];

  it('sums the effort of estimated stories', () => {
    expect(totalEffort(stories)).toBe(2.5);
    expect(totalEffort([])).toBe(0);
  });
});
