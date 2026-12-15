// SPDX-License-Identifier: AGPL-3.0-only
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import {
  TUI_BREAKPOINT,
  TuiDialogService,
  TuiNotificationService,
  provideTaiga,
} from '@taiga-ui/core';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { DragSession } from '../../../core/drag/drag-session';
import { feature, release, sprint, story } from '../../../core/backlog/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Project, ProjectRole } from '../../../model/project';
import { SprintAutoplanData } from '../sprint-autoplan-dialog/sprint-autoplan-dialog';
import { ProjectPlanning } from './project-planning';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { flushReleaseTags, flushRepositories } from '../../../core/scm/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { flushFollowers } from '../../../core/followers/testing';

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

describe('ProjectPlanning', () => {
  let fixture: ComponentFixture<ProjectPlanning>;
  let http: HttpTestingController;
  let context: ProjectContext;
  const confirmed = vi.fn(() => of(true));

  const el = (): HTMLElement => fixture.nativeElement;
  const query = (testid: string): HTMLElement | null =>
    el().querySelector(`[data-testid="${testid}"]`);
  const click = async (testid: string) => {
    (query(testid) as HTMLElement).click();
    await fixture.whenStable();
  };

  let events: FakeEvents;
  const breakpoint = signal<'mobile' | 'desktopSmall' | 'desktopLarge' | null>('desktopLarge');

  beforeEach(async () => {
    breakpoint.set('desktopLarge');
    confirmed.mockClear();
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ProjectPlanning,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
        { provide: TuiDialogService, useValue: { open: confirmed } },
        provideFakeEvents(events),
        { provide: TUI_BREAKPOINT, useValue: breakpoint },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    context = TestBed.inject(ProjectContext);
    TestBed.inject(Auth).me.set(user);
  });

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    flushRepositories(http);
    flushReleaseTags(http);
    http.verify();
  });

  async function start(roles: ProjectRole[], overrides: Partial<Project> = {}) {
    context.set(project(roles, overrides));
    fixture = TestBed.createComponent(ProjectPlanning);
    await fixture.whenStable();
  }

  const base = '/api/v1/projects/5';

  async function flushPlan(
    options: {
      releases?: ReturnType<typeof release>[];
      sprints?: ReturnType<typeof sprint>[];
      running?: ReturnType<typeof sprint>[];
      backlog?: ReturnType<typeof story>[];
      sprintStories?: ReturnType<typeof story>[];
      storiesBySprint?: Record<number, ReturnType<typeof story>[]>;
    } = {},
  ) {
    const releases = options.releases ?? [release({ state: 'IN_PROGRESS', sprintCount: 1 })];
    const sprints = options.sprints ?? [sprint()];
    http.expectOne(`${base}/releases`).flush(releases);
    http
      .expectOne((r) => r.url === `${base}/sprints` && !r.params.has('state'))
      .flush(options.running ?? []);
    http
      .expectOne((r) => r.url === `${base}/stories` && r.params.get('bucket') === 'BACKLOG')
      .flush(options.backlog ?? [story({ id: 31, uid: 3, state: 'ESTIMATED', effort: 5 })]);
    http.expectOne(`${base}/features`).flush([feature()]);
    await fixture.whenStable();
    if (releases.length) {
      http.expectOne(`${base}/releases/${releases[0].id}/sprints`).flush(sprints);
      await fixture.whenStable();
      for (const s of sprints) {
        http
          .expectOne((r) => r.url === `${base}/stories` && r.params.get('sprintId') === `${s.id}`)
          .flush(options.storiesBySprint?.[s.id] ?? options.sprintStories ?? []);
      }
    }
    await fixture.whenStable();
  }

  /** The data the last opened auto planning dialog received. */
  const autoplanData = () =>
    ((confirmed.mock.calls.at(-1) as unknown[] | undefined)?.[1] as { data: SprintAutoplanData })
      .data;
  it('shows the loading skeleton, then the release, backlog and sprint columns', async () => {
    await start(['PRODUCT_OWNER']);
    expect(query('kn-project-planning-loading')).toBeTruthy();
    await flushPlan();
    expect(query('kn-project-planning-loading')).toBeNull();
    expect(query('kn-release-1')).toBeTruthy();
    expect(query('kn-project-planning-release-state')?.textContent).toContain('planning.state');
    expect(query('kn-plan-story-3')).toBeTruthy();
    expect(query('kn-sprint-21')).toBeTruthy();
    expect(query('kn-sprint-21-stories-list-empty')).toBeTruthy();
  });

  it('clamps a long release vision and offers to expand it', async () => {
    const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300);
    try {
      await start(['PRODUCT_OWNER']);
      await flushPlan({
        releases: [release({ state: 'IN_PROGRESS', sprintCount: 1, vision: 'Line '.repeat(14) })],
      });
      await fixture.whenStable();
      const vision = query('kn-project-planning-release-vision')!;
      expect(vision.classList.contains('expanded')).toBe(false);
      query('kn-project-planning-release-vision-toggle')?.click();
      await fixture.whenStable();
      expect(vision.classList.contains('expanded')).toBe(true);
      query('kn-project-planning-release-vision-toggle')?.click();
      await fixture.whenStable();
      expect(vision.classList.contains('expanded')).toBe(false);
    } finally {
      height.mockRestore();
    }
  });

  it('offers write actions to a product owner and hides them from a team member', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    expect(query('kn-project-planning-create-sprint-button')).toBeTruthy();
    // With a release shown, New release, Generate sprints and Generate notes are in the header's
    // "..." menu.
    mountPortals();
    await click('kn-page-menu-button');
    await settlePortals();
    const menu = (id: string) => document.body.querySelector(`[data-testid="${id}"]`);
    expect(menu('kn-project-planning-create-release-button')).toBeTruthy();
    expect(menu('kn-project-planning-generate-sprints-button')).toBeTruthy();
    expect(menu('kn-project-planning-generate-notes-button')).toBeTruthy();
    expect(query('kn-sprint-21-activate')).toBeTruthy();
    expect(query('kn-plan-story-3-handle')).toBeTruthy();
  });

  it('is read only for a team member', async () => {
    await start(['TEAM_MEMBER']);
    await flushPlan();
    expect(query('kn-project-planning-readonly-notice')).toBeTruthy();
    // The header's "..." menu keeps only Generate notes, which reading allows.
    mountPortals();
    await click('kn-page-menu-button');
    await settlePortals();
    const menu = (id: string) => document.body.querySelector(`[data-testid="${id}"]`);
    expect(menu('kn-project-planning-generate-notes-button')).toBeTruthy();
    expect(menu('kn-project-planning-generate-sprints-button')).toBeNull();
    expect(menu('kn-project-planning-create-release-button')).toBeNull();
    expect(query('kn-project-planning-create-sprint-button')).toBeNull();
    expect(query('kn-sprint-21-activate')).toBeNull();
    expect(query('kn-plan-story-3-handle')).toBeNull();
    expect(query('kn-plan-story-3-menu')).toBeNull();
  });

  it('is read only on an archived project with a notice', async () => {
    await start(['PRODUCT_OWNER'], { archived: true, owned: true });
    await flushPlan();
    expect(query('kn-project-planning-archived-notice')).toBeTruthy();
    expect(query('kn-project-planning-create-release-button')).toBeNull();
    expect(query('kn-release-1-activate')).toBeNull();
  });

  it('shows the empty states without release and without sprint', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan({ releases: [] });
    expect(query('kn-release-list-empty')).toBeTruthy();
    expect(query('kn-release-list-empty-create-button')).toBeNull();
    expect(query('kn-project-planning-create-release-button')).toBeTruthy();
    expect(query('kn-project-planning-no-release')).toBeNull();
    expect(query('kn-project-planning-board')).toBeNull();
  });

  it('shows the empty sprint state with a create action', async () => {
    await start(['SCRUM_MASTER']);
    await flushPlan({ sprints: [] });
    expect(query('kn-project-planning-sprints-empty')).toBeTruthy();
    expect(query('kn-project-planning-sprints-empty-create-button')).toBeTruthy();
  });

  it('shows an error with retry that reloads', async () => {
    await start(['TEAM_MEMBER']);
    for (const request of http.match(() => true)) {
      if (!request.cancelled) {
        request.flush({}, { status: 500, statusText: 'Server Error' });
      }
    }
    await fixture.whenStable();
    expect(query('kn-project-planning-error')).toBeTruthy();
    await click('kn-project-planning-retry-button');
    await flushPlan({ releases: [] });
    expect(query('kn-project-planning-error')).toBeNull();
  });

  it('plans a story from the keyboard menu path through the API with a confirm-free call', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    const component = fixture.componentInstance as unknown as {
      onPlan: (r: { story: ReturnType<typeof story>; sprint: ReturnType<typeof sprint> }) => void;
    };
    component.onPlan({
      story: story({ id: 31, uid: 3, state: 'ESTIMATED' }),
      sprint: sprint(),
    });
    const req = http.expectOne(`${base}/stories/31/plan`);
    expect(req.request.body).toEqual({ sprintId: 21 });
    req.flush(story());
    await fixture.whenStable();
    expect(query('kn-project-planning-announcer')?.textContent).toContain('planning.story.planned');
    http.match(() => true);
  });

  it('focuses the planned row of the destination list after planning from the menu', async () => {
    await start(['PRODUCT_OWNER']);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await flushPlan();
    const component = fixture.componentInstance as unknown as {
      onPlan: (r: { story: ReturnType<typeof story>; sprint: ReturnType<typeof sprint> }) => void;
    };
    component.onPlan({
      story: story({ id: 31, uid: 3, state: 'ESTIMATED' }),
      sprint: sprint(),
    });
    http.expectOne(`${base}/stories/31/plan`).flush(story());
    await fixture.whenStable();
    await flushPlan({
      backlog: [],
      sprintStories: [story({ id: 31, uid: 3, state: 'PLANNED', sprintId: 21, effort: 5 })],
    });
    await new Promise((resolve) => setTimeout(resolve));
    const row = query('kn-plan-story-3');
    expect(row).toBeTruthy();
    expect(row?.contains(document.activeElement)).toBe(true);
  });

  it('plans a dropped backlog story at the dropped position and ignores forbidden drops', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    const component = fixture.componentInstance as unknown as {
      onDropped: (drop: unknown) => void;
    };
    const estimated = story({ id: 31, uid: 3, state: 'ESTIMATED' });
    component.onDropped({
      story: estimated,
      from: { kind: 'backlog' },
      to: { kind: 'sprint', sprint: sprint() },
      index: 1,
    });
    expect(http.expectOne(`${base}/stories/31/plan`).request.body).toEqual({
      sprintId: 21,
      rank: 2,
    });
    component.onDropped({
      story: story({ state: 'ACCEPTED' }),
      from: { kind: 'backlog' },
      to: { kind: 'sprint', sprint: sprint() },
      index: 0,
    });
    http.verify();
  });

  it('asks for a named confirmation before activating a sprint', async () => {
    await start(['SCRUM_MASTER']);
    await flushPlan();
    await click('kn-sprint-21-activate');
    expect(confirmed).toHaveBeenCalled();
    const request = http.expectOne(`${base}/sprints/21/activate`);
    expect(request.request.method).toBe('POST');
    request.flush(sprint({ state: 'IN_PROGRESS' }));
    await fixture.whenStable();
    http.match(() => true);
  });

  it('marks a story done from the sprint list when the sprint is in progress', async () => {
    await start(['PRODUCT_OWNER']);
    const running = sprint({ state: 'IN_PROGRESS', storyCount: 1 });
    await flushPlan({
      sprints: [running],
      running: [running],
      sprintStories: [story({ id: 40, uid: 4, state: 'IN_PROGRESS', sprintId: 21 })],
    });
    mountPortals();
    await click('kn-plan-story-4-menu');
    await settlePortals();
    document.body.querySelector<HTMLElement>('[data-testid="kn-plan-story-4-done"]')?.click();
    expect(http.expectOne(`${base}/stories/40/done`).request.method).toBe('POST');
    http.match(() => true);
  });

  it('asks before marking done a story with open tasks, and keeps it on cancel', async () => {
    await start(['PRODUCT_OWNER']);
    const running = sprint({ state: 'IN_PROGRESS', storyCount: 1 });
    const open = story({
      id: 40,
      uid: 4,
      state: 'IN_PROGRESS',
      sprintId: 21,
      taskCount: 2,
      doneTaskCount: 1,
    });
    await flushPlan({ sprints: [running], running: [running], sprintStories: [open] });
    mountPortals();
    confirmed.mockClear();
    confirmed.mockReturnValueOnce(of(false));
    await click('kn-plan-story-4-menu');
    await settlePortals();
    document.body.querySelector<HTMLElement>('[data-testid="kn-plan-story-4-done"]')?.click();
    expect(confirmed).toHaveBeenCalledTimes(1);
    http.expectNone(`${base}/stories/40/done`);
    http.match(() => true);
  });

  it('opens the release charts and the burndown of a started sprint for a reader', async () => {
    await start(['STAKEHOLDER']);
    mountPortals();
    await flushPlan({ sprints: [sprint({ state: 'IN_PROGRESS' })] });
    await click('kn-report-release-button');
    expect(confirmed).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ label: 'reports.open', size: 'l' }),
    );
    confirmed.mockClear();
    await click('kn-sprint-21-menu');
    await settlePortals();
    document.body
      .querySelector<HTMLElement>('[data-testid="kn-report-sprint-21-burndown"]')
      ?.click();
    await fixture.whenStable();
    expect(confirmed).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ label: 'reports.open', size: 'l' }),
    );
  });

  const five = [1, 2, 3, 4, 5].map((n) =>
    sprint({ id: 20 + n, index: n, orderNumber: n, state: 'WAIT' }),
  );
  const sprintColumns = () => Array.from(el().querySelectorAll('kn-sprint-column'));
  const shownSprints = () =>
    sprintColumns()
      .filter((column) => !column.hasAttribute('inert'))
      .map((column) => column.firstElementChild?.getAttribute('data-testid'));

  it('pages the sprint columns instead of cutting the last one', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan({ sprints: five });
    expect(shownSprints()).toEqual(['kn-sprint-21', 'kn-sprint-22', 'kn-sprint-23']);
    expect(query('kn-project-planning-pager-label')?.textContent).toContain('planning.pager.label');
    expect((query('kn-project-planning-pager-previous') as HTMLButtonElement).disabled).toBe(true);
    await click('kn-project-planning-pager-next');
    await click('kn-project-planning-pager-next');
    expect(shownSprints()).toEqual(['kn-sprint-23', 'kn-sprint-24', 'kn-sprint-25']);
    expect((query('kn-project-planning-pager-next') as HTMLButtonElement).disabled).toBe(true);
    await click('kn-project-planning-pager-previous');
    expect(shownSprints()).toEqual(['kn-sprint-22', 'kn-sprint-23', 'kn-sprint-24']);
  });

  it('keeps every sprint column rendered and lets a drag reach the ones out of the page', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan({ sprints: five });
    expect(sprintColumns()).toHaveLength(5);
    const session = TestBed.inject(DragSession);

    session.start();
    fixture.detectChanges();
    expect(shownSprints()).toHaveLength(5);

    session.stop();
    fixture.detectChanges();
    expect(shownSprints()).toEqual(['kn-sprint-21', 'kn-sprint-22', 'kn-sprint-23']);
  });

  it('shows no pager when every sprint fits', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    expect(query('kn-project-planning-pager')).toBeNull();
  });

  it('pages to the sprint of the open story when it leaves the page', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan({
      sprints: five,
      storiesBySprint: { 25: [story({ id: 45, uid: 9, sprintId: 25, state: 'PLANNED' })] },
    });
    expect(shownSprints()).toEqual(['kn-sprint-21', 'kn-sprint-22', 'kn-sprint-23']);
    const page = fixture.componentInstance as unknown as {
      selectedStoryId: { set(id: number | null): void };
    };
    page.selectedStoryId.set(45);
    await fixture.whenStable();
    // The details panel loads the story; its requests are not what this test is about.
    http.match(() => true);
    expect(shownSprints()).toEqual(['kn-sprint-23', 'kn-sprint-24', 'kn-sprint-25']);
    await click('kn-project-planning-pager-previous');
    expect(shownSprints()).toEqual(['kn-sprint-22', 'kn-sprint-23', 'kn-sprint-24']);
  });

  it('pages to the sprint of a story opened from a link once the plan is read', async () => {
    await start(['PRODUCT_OWNER']);
    const page = fixture.componentInstance as unknown as {
      selectedStoryId: { set(id: number | null): void };
    };
    page.selectedStoryId.set(45);
    await fixture.whenStable();
    await flushPlan({
      sprints: five.map((item) => (item.id === 21 ? { ...item, state: 'IN_PROGRESS' } : item)),
      storiesBySprint: { 25: [story({ id: 45, uid: 9, sprintId: 25, state: 'PLANNED' })] },
    });
    // The details panel loads the story; its requests are not what this test is about.
    http.match(() => true);
    expect(shownSprints()).toEqual(['kn-sprint-23', 'kn-sprint-24', 'kn-sprint-25']);
  });

  it('opens on the running sprint', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan({
      sprints: five.map((item) => (item.id === 24 ? { ...item, state: 'IN_PROGRESS' } : item)),
    });
    expect(shownSprints()).toEqual(['kn-sprint-23', 'kn-sprint-24', 'kn-sprint-25']);
  });

  describe('sprint strip', () => {
    const observers: ResizeObserverCallback[] = [];
    let scrollLeft = 0;
    const strip = () => query('kn-project-planning-board') as HTMLElement;
    const firstShown = () =>
      (fixture.componentInstance as unknown as { start: () => number }).start();
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const standinIn = (sprintId: number) =>
      query(`kn-sprint-${sprintId}-stories-list`)?.querySelector('li.standin') ?? null;

    beforeEach(() => {
      observers.length = 0;
      scrollLeft = 0;
      // The strip then takes the whole columns area, the width these tests give it.
      localStorage.setItem('kn-planning-backlog', 'false');
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: ResizeObserverCallback) {
            observers.push(callback);
          }
          observe(): void {}
          disconnect(): void {}
        },
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      localStorage.removeItem('kn-planning-backlog');
    });

    async function resize(width: number) {
      const columns = strip().parentElement!;
      Object.defineProperty(columns, 'clientWidth', { configurable: true, value: width });
      observers.forEach((callback) => callback([], {} as ResizeObserver));
      await fixture.whenStable();
    }

    /**
     * Five sprints of one story each, the strip `width` px wide (848: 2 columns of two small notes
     * stretched to 195.75 px, 431.5 px apart: the columns are as wide as their notes).
     */
    async function open(width: number) {
      await start(['PRODUCT_OWNER']);
      await flushPlan({
        sprints: five,
        sprintStories: [story({ id: 41, uid: 7, state: 'PLANNED' })],
      });
      Object.defineProperty(strip(), 'scrollLeft', {
        configurable: true,
        get: () => scrollLeft,
        set: (value: number) => (scrollLeft = value),
      });
      await resize(width);
    }

    async function autoScroll(left: number) {
      scrollLeft = left;
      strip().dispatchEvent(new Event('scroll'));
      await frame();
      await fixture.whenStable();
    }

    it('follows the drag auto-scroll with the pager, then snaps the strip after the drop', async () => {
      await open(848);
      const session = TestBed.inject(DragSession);
      session.start();
      await fixture.whenStable();

      await autoScroll(2 * 431.5 + 100);
      expect(firstShown()).toBe(2);
      expect(scrollLeft).toBe(963);

      session.stop();
      await fixture.whenStable();
      expect(scrollLeft).toBe(2 * 431.5);
      expect(shownSprints()).toEqual(['kn-sprint-23', 'kn-sprint-24']);
    });

    it('ignores scroll events outside a drag', async () => {
      await open(848);
      await autoScroll(2 * 431.5);
      expect(firstShown()).toBe(0);
    });

    it('keeps a full last page when a resize shows more columns', async () => {
      await open(400);
      for (let i = 0; i < 4; i++) {
        await click('kn-project-planning-pager-next');
      }
      expect(shownSprints()).toEqual(['kn-sprint-25']);

      await resize(1436);

      expect(shownSprints()).toEqual(['kn-sprint-23', 'kn-sprint-24', 'kn-sprint-25']);
      // 3 columns of two notes stretched to (1435 - 104) / 6 px, rounded down to 221.75 px.
      expect(scrollLeft).toBe(2 * (2 * 221.75 + 8 + 16 + 16));
    });

    it('moves the focus to the first visible column when its column leaves the page', async () => {
      await open(1436);
      (query('kn-sprint-23-title') as HTMLElement).focus();

      await resize(400);

      expect(document.activeElement?.getAttribute('data-testid')).toBe('kn-sprint-21-title');
    });

    it('silences the pager while a drag scrolls it', async () => {
      await open(400);
      const label = query('kn-project-planning-pager-label') as HTMLElement;
      expect(label.getAttribute('aria-live')).toBe('polite');
      const session = TestBed.inject(DragSession);

      session.start();
      await fixture.whenStable();
      expect(label.getAttribute('aria-live')).toBe('off');

      session.stop();
      await fixture.whenStable();
      expect(label.getAttribute('aria-live')).toBe('polite');
    });

    it('draws stand-ins far from the page and keeps the stories of the columns a drag crossed', async () => {
      await open(400);
      expect(standinIn(22)).toBeNull();
      expect(standinIn(23)).toBeTruthy();
      const session = TestBed.inject(DragSession);
      session.start();
      await fixture.whenStable();

      await autoScroll(3 * 416);
      expect(el().querySelector('li.standin')).toBeNull();

      session.stop();
      await fixture.whenStable();
      expect(standinIn(21)).toBeTruthy();
      expect(standinIn(23)).toBeNull();
    });
  });

  it('applies the display mode of the window bar to the backlog and the sprint lists', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    await click('kn-project-planning-mode-list');
    expect(query('kn-sprint-21-stories-list')?.classList).toContain('kn-note-grid-list');
    expect(query('kn-project-planning-backlog-list')?.classList).toContain('kn-note-grid-list');
  });

  it('plans the stories picked in the "Plan stories" dialog one after the other', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    const picked = [story({ id: 31, uid: 3 }), story({ id: 32, uid: 5 })];
    confirmed.mockReturnValueOnce(of(picked) as never);
    (fixture.componentInstance as unknown as { openPlanDialog(s: unknown): void }).openPlanDialog(
      sprint(),
    );
    const first = http.expectOne(`${base}/stories/31/plan`);
    expect(first.request.body).toEqual({ sprintId: 21 });
    http.expectNone(`${base}/stories/32/plan`);
    first.flush(story({ id: 31 }));
    http.expectOne(`${base}/stories/32/plan`).flush(story({ id: 32 }));
    http.match(() => true).forEach((request) => request.flush([]));
  });

  it('opens the auto planning dialog with the velocity of the last done sprint', async () => {
    await start(['PRODUCT_OWNER']);
    const done = sprint({ id: 20, state: 'DONE', velocity: 13 });
    const waiting = sprint({ id: 21, orderNumber: 2, index: 2 });
    await flushPlan({ sprints: [done, waiting] });
    confirmed.mockReturnValueOnce(of([story({ id: 31 })]) as never);
    (
      fixture.componentInstance as unknown as { openAutoplanDialog(s: unknown): void }
    ).openAutoplanDialog(waiting);
    const data = autoplanData();
    expect(data.velocity).toBe(13);
    data.plan(8).subscribe();
    const request = http.expectOne(`${base}/sprints/21/auto-plan`);
    expect(request.request.body).toEqual({ plannedVelocity: 8 });
    request.flush([]);
    http.match(() => true).forEach((pending) => pending.flush([]));
  });

  it('auto plans a release through the same dialog, with the release texts', async () => {
    await start(['SCRUM_MASTER']);
    const done = sprint({ id: 20, state: 'DONE', velocity: 9 });
    await flushPlan({ sprints: [done, sprint({ id: 21, orderNumber: 2, index: 2 })] });
    confirmed.mockReturnValueOnce(of([story({ id: 31 })]) as never);
    (
      fixture.componentInstance as unknown as { openReleaseAutoplanDialog(r: unknown): void }
    ).openReleaseAutoplanDialog(release());
    const data = autoplanData();
    expect(data).toMatchObject({
      velocity: 9,
      hint: 'planning.releaseAutoPlan.hint',
      failed: 'planning.releaseAutoPlan.failed',
    });
    data.plan(9).subscribe();
    const request = http.expectOne(`${base}/releases/1/auto-plan`);
    expect(request.request.body).toEqual({ plannedVelocity: 9 });
    request.flush([]);
    http.match(() => true).forEach((pending) => pending.flush([]));
  });

  it('says why a release auto planning planned nothing', async () => {
    const run = async (
      sprints: ReturnType<typeof sprint>[],
      backlog: ReturnType<typeof story>[],
    ): Promise<string[]> => {
      fixture?.destroy();
      await start(['SCRUM_MASTER']);
      await flushPlan({ sprints, backlog });
      const translate = vi.spyOn(TestBed.inject(TranslocoService), 'translate');
      confirmed.mockReturnValueOnce(of([]) as never);
      (
        fixture.componentInstance as unknown as { openReleaseAutoplanDialog(r: unknown): void }
      ).openReleaseAutoplanDialog(release());
      const keys = translate.mock.calls.map(([key]) => String(key));
      translate.mockRestore();
      http.match(() => true).forEach((pending) => pending.flush([]));
      return keys;
    };
    const estimated = [story({ id: 31, state: 'ESTIMATED', effort: 5 })];
    const waiting = sprint({ id: 21, state: 'WAIT' });

    const full = await run([waiting], estimated);
    expect(full).toContain('planning.releaseAutoPlan.full');
    expect(full).toContain('planning.autoPlan.leftOne');

    expect(await run([sprint({ id: 21, state: 'IN_PROGRESS' })], estimated)).toContain(
      'planning.releaseAutoPlan.noWaiting',
    );

    const empty = await run([waiting], []);
    expect(empty).toContain('planning.releaseAutoPlan.noEstimated');
    expect(empty).not.toContain('planning.autoPlan.leftNone');
  });

  it('unplans all the stories of a release after a confirmation and counts what moved', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan({ sprints: [sprint({ storyCount: 2 })] });
    const translate = vi.spyOn(TestBed.inject(TranslocoService), 'translate');
    (
      fixture.componentInstance as unknown as { releaseTransition(r: unknown, a: string): void }
    ).releaseTransition(release(), 'unplanAll');
    expect(confirmed).toHaveBeenCalled();
    expect(translate).toHaveBeenCalledWith(expect.stringContaining('details.counts.stories'), {
      count: 2,
    });
    const request = http.expectOne(`${base}/releases/1/unplan-all`);
    expect(request.request.method).toBe('POST');
    request.flush([story()]);
    await fixture.whenStable();
    expect(translate).toHaveBeenCalledWith(expect.stringContaining('details.counts.stories'), {
      count: 1,
    });
    http.match(() => true).forEach((pending) => pending.flush([]));
  });

  it('unplans all the stories of a sprint after a confirmation', async () => {
    await start(['SCRUM_MASTER']);
    await flushPlan({ sprints: [sprint({ storyCount: 2 })] });
    (
      fixture.componentInstance as unknown as { sprintTransition(s: unknown, a: string): void }
    ).sprintTransition(sprint({ storyCount: 2 }), 'unplanAll');
    expect(confirmed).toHaveBeenCalled();
    const request = http.expectOne(`${base}/sprints/21/unplan-all`);
    expect(request.request.method).toBe('POST');
    request.flush([story()]);
    await fixture.whenStable();
    http.match(() => true).forEach((pending) => pending.flush([]));
  });

  it('saves the release vision from the details panel, keeping the other fields', async () => {
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    await click('kn-project-planning-release-name');
    await click('kn-release-detail-tab-notes');
    const input = query('kn-release-detail-vision-input') as HTMLTextAreaElement;
    input.value = 'New vision';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await click('kn-release-detail-vision-save');
    const request = http.expectOne({ method: 'PUT', url: `${base}/releases/1` });
    expect(request.request.body).toEqual({
      name: 'R1',
      vision: 'New vision',
      startDate: '2026-01-01',
      endDate: '2026-03-31',
    });
    request.flush(release({ vision: 'New vision' }));
    http.match(() => true).forEach((pending) => pending.flush([]));
  });
  it('hides the backlog column on demand and remembers it for the viewer', async () => {
    localStorage.removeItem('kn-planning-backlog');
    try {
      await start(['PRODUCT_OWNER']);
      await flushPlan();
      expect(query('kn-project-planning-backlog')).toBeTruthy();
      expect(query('kn-project-planning-backlog-toggle')?.getAttribute('aria-pressed')).toBe(
        'true',
      );
      await click('kn-project-planning-backlog-toggle');
      expect(query('kn-project-planning-backlog')).toBeNull();
      expect(query('kn-sprint-21')).toBeTruthy();
      expect(localStorage.getItem('kn-planning-backlog')).toBe('false');
    } finally {
      localStorage.removeItem('kn-planning-backlog');
    }
  });

  it('on a phone, shows the sprints first and the backlog in their place on demand', async () => {
    localStorage.removeItem('kn-planning-backlog');
    breakpoint.set('mobile');
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    expect(query('kn-project-planning-backlog')).toBeNull();
    expect(query('kn-sprint-21')).toBeTruthy();
    const stored = localStorage.getItem('kn-planning-backlog');
    expect(query('kn-project-planning-backlog-toggle')).toBeNull();
    expect(query('kn-project-planning-view-sprints')?.textContent?.trim()).toBe(
      'planning.view.sprints',
    );
    expect(query('kn-project-planning-view-sprints')?.getAttribute('aria-pressed')).toBe('true');
    await click('kn-project-planning-view-backlog');
    expect(query('kn-project-planning-view-backlog')?.getAttribute('aria-pressed')).toBe('true');
    expect(query('kn-project-planning-view-sprints')?.getAttribute('aria-pressed')).toBe('false');
    expect(query('kn-project-planning-pager')).toBeNull();
    expect(query('kn-project-planning-backlog')).toBeTruthy();
    expect(query('kn-project-planning-backlog')?.parentElement?.classList).toContain(
      'backlog-only',
    );
    expect(localStorage.getItem('kn-planning-backlog')).toBe(stored);
  });

  it('keeps the open release and its tab in the URL', async () => {
    const router = TestBed.inject(Router);
    await start(['PRODUCT_OWNER']);
    await flushPlan();
    await click('kn-project-planning-release-name');
    expect(query('kn-release-detail-tags')).toBeTruthy();
    await click('kn-release-detail-tab-notes');
    await fixture.whenStable();
    expect(router.url).toBe('/?release=1&tab=notes');
    await click('kn-sprint-21-title');
    expect(router.url).toBe('/?sprint=21');
    expect(query('kn-sprint-detail-tab-panel-details')).toBeTruthy();
  });

  describe('live events', () => {
    const next = sprint({ id: 22, index: 2, orderNumber: 2, startDate: '2026-01-15' });
    const planned = (id: number, uid: number, sprintId: number, rank: number) =>
      story({ id, uid, state: 'PLANNED', sprintId, rank, effort: 3 });
    const emit = async (type: string, id: number, item: object | null) => {
      events.emit(kanopEvent(type, { projectId: 5, id, item, actorId: 2 }));
      await fixture.whenStable();
    };
    const notes = (list: string) =>
      Array.from(query(list)?.querySelectorAll('[data-testid^="kn-plan-story-"]') ?? [])
        .map((note) => note.getAttribute('data-testid') ?? '')
        .filter((testid) => /^kn-plan-story-\d+$/.test(testid));
    const backlog = () => notes('kn-project-planning-backlog-list');
    const inSprint = (id: number) => notes(`kn-sprint-${id}-stories-list`);

    it('moves a story between sprints at its rank, as planned elsewhere', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan({
        sprints: [sprint(), next],
        storiesBySprint: {
          21: [planned(40, 4, 21, 1), planned(41, 5, 21, 2)],
          22: [planned(42, 6, 22, 1)],
        },
      });
      await emit('story.moved', 40, planned(40, 4, 22, 1));
      await emit('story.ranked', 42, planned(42, 6, 22, 2));
      await emit('story.ranked', 41, planned(41, 5, 21, 1));
      expect(inSprint(21)).toEqual(['kn-plan-story-5']);
      expect(inSprint(22)).toEqual(['kn-plan-story-4', 'kn-plan-story-6']);
    });

    it('plans and unplans a backlog story, and shows a story estimated elsewhere', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan();
      await emit('story.moved', 31, planned(31, 3, 21, 1));
      expect(backlog()).toEqual([]);
      expect(inSprint(21)).toEqual(['kn-plan-story-3']);
      await emit('story.moved', 31, story({ id: 31, uid: 3, state: 'ESTIMATED', rank: 2 }));
      await emit('story.updated', 32, story({ id: 32, uid: 8, state: 'ESTIMATED', rank: 1 }));
      expect(inSprint(21)).toEqual([]);
      expect(backlog()).toEqual(['kn-plan-story-8', 'kn-plan-story-3']);
      await emit('story.deleted', 32, null);
      expect(backlog()).toEqual(['kn-plan-story-3']);
    });

    it('adds, updates and removes the sprints of the shown release only', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan({ sprints: [sprint(), next] });
      await emit('sprint.created', 23, sprint({ id: 23, index: 3, orderNumber: 3 }));
      await emit('sprint.created', 30, sprint({ id: 30, releaseId: 2, index: 1 }));
      await emit('sprint.activated', 21, sprint({ state: 'IN_PROGRESS' }));
      await emit('sprint.deleted', 22, null);
      expect(sprintColumnIds()).toEqual(['kn-sprint-21', 'kn-sprint-23']);
      expect(query('kn-sprint-23-stories-list-empty')).toBeTruthy();
      expect(query('kn-sprint-21-state')?.textContent).toContain('planning.state.IN_PROGRESS');
    });

    it('follows a release changed elsewhere, then reads everything again on reset', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan();
      const renamed = release({ state: 'IN_PROGRESS', sprintCount: 1, name: 'Renamed' });
      await emit('release.updated', 1, renamed);
      expect(query('kn-release-1-name')?.textContent).toContain('Renamed');
      events.emit(kanopEvent('reset'));
      await fixture.whenStable();
      await flushPlan({ backlog: [] });
      expect(query('kn-release-1-name')?.textContent).toContain('R1');
      expect(backlog()).toEqual([]);
    });

    it('lets the newest of two overlapping reloads win, for the lists and the sprints', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan();
      const planning = fixture.componentInstance as unknown as { refresh(): void };
      /** Answers the open requests matching `match`; returns how many were cancelled. */
      const answer = (match: string | ((req: HttpRequest<unknown>) => boolean), body: unknown) => {
        let cancelled = 0;
        http
          .match(match)
          .forEach((req) => (req.cancelled ? cancelled++ : req.flush(body as object)));
        return cancelled;
      };
      const answerLists = async (backlogStories: ReturnType<typeof story>[]) => {
        const cancelled =
          answer(`${base}/releases`, [release({ state: 'IN_PROGRESS', sprintCount: 1 })]) +
          answer((r) => r.url === `${base}/sprints` && !r.params.has('state'), []) +
          answer(
            (r) => r.url === `${base}/stories` && r.params.get('bucket') === 'BACKLOG',
            backlogStories,
          ) +
          answer(`${base}/features`, [feature()]);
        await fixture.whenStable();
        return cancelled;
      };
      const sprintStoriesRead = (r: HttpRequest<unknown>) =>
        r.url === `${base}/stories` && r.params.get('sprintId') === '21';
      const older = story({ id: 31, uid: 3, state: 'ESTIMATED', effort: 5 });

      planning.refresh();
      planning.refresh();
      expect(await answerLists([])).toBe(4);
      answer(`${base}/releases/1/sprints`, [sprint()]);
      await fixture.whenStable();
      answer(sprintStoriesRead, []);
      await fixture.whenStable();
      expect(backlog()).toEqual([]);

      planning.refresh();
      expect(await answerLists([older])).toBe(0);
      planning.refresh();
      expect(await answerLists([])).toBe(0);
      expect(answer(`${base}/releases/1/sprints`, [sprint()])).toBe(1);
      await fixture.whenStable();
      answer(sprintStoriesRead, [planned(40, 4, 21, 1)]);
      await fixture.whenStable();
      expect(backlog()).toEqual([]);
      expect(inSprint(21)).toEqual(['kn-plan-story-4']);
    });

    it('applies a change received during a reload on top of its answer', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan();
      events.emit(kanopEvent('reset'));
      await fixture.whenStable();
      await emit('story.moved', 31, planned(31, 3, 21, 1));
      await flushPlan();
      expect(backlog()).toEqual([]);
      expect(inSprint(21)).toEqual(['kn-plan-story-3']);
    });

    it('keeps the list being dropped into still during a drag, then applies the moves', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan({
        sprints: [sprint(), next],
        storiesBySprint: { 21: [planned(40, 4, 21, 1)], 22: [planned(42, 6, 22, 1)] },
      });
      const drag = TestBed.inject(DragSession);
      drag.start();
      await fixture.whenStable();
      await emit('story.moved', 40, planned(40, 4, 22, 1));
      await emit('story.ranked', 42, planned(42, 6, 22, 2));
      expect(inSprint(21)).toEqual(['kn-plan-story-4']);
      expect(inSprint(22)).toEqual(['kn-plan-story-6']);
      drag.stop();
      await fixture.whenStable();
      expect(inSprint(21)).toEqual([]);
      expect(inSprint(22)).toEqual(['kn-plan-story-4', 'kn-plan-story-6']);
    });

    it('names who changed the open story being edited and keeps the typed text', async () => {
      await start(['PRODUCT_OWNER']);
      await flushPlan();
      await click('kn-plan-story-3-open');
      const backlogStory = story({ id: 31, uid: 3, state: 'ESTIMATED', effort: 5 });
      http.expectOne(`${base}/stories/31`).flush(backlogStory);
      await fixture.whenStable();
      http.match(`${base}/stories/31/acceptance-tests`).forEach((req) => req.flush([]));
      const name = query('kn-story-detail-name-input') as HTMLTextAreaElement;
      name.value = 'My draft';
      name.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      await emit('story.updated', 31, { ...backlogStory, name: 'Their name' });
      http.expectOne(`${base}/members`).flush([]);
      await fixture.whenStable();
      expect(name.value).toBe('My draft');
      expect(query('kn-story-detail-remote-change')).toBeTruthy();
      expect(query('kn-plan-story-3')?.textContent).toContain('Their name');
      flushFollowers(http);
    });

    it('closes the details of a sprint deleted elsewhere', async () => {
      const router = TestBed.inject(Router);
      await start(['PRODUCT_OWNER']);
      await flushPlan({ sprints: [sprint(), next] });
      await click('kn-sprint-22-title');
      expect(router.url).toBe('/?sprint=22');
      await emit('sprint.deleted', 22, null);
      expect(query('kn-sprint-detail-tab-panel-details')).toBeNull();
      expect(router.url).toBe('/');
    });
  });

  const sprintColumnIds = () =>
    Array.from(el().querySelectorAll('kn-sprint-column')).map((column) =>
      column.firstElementChild?.getAttribute('data-testid'),
    );
});
