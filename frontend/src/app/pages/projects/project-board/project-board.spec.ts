// SPDX-License-Identifier: AGPL-3.0-only
import { By } from '@angular/platform-browser';
import { RevealSelected } from '../../../shared/reveal-selected/reveal-selected';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { boardColumns, feature, release, sprint, story, task } from '../../../core/backlog/testing';
import { flushMembers } from '../../../core/project/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Project, ProjectRole } from '../../../model/project';
import { ProjectBoard, defaultBoardSprint } from './project-board';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { flushRepositories } from '../../../core/scm/testing';
import { flushFollowers } from '../../../core/followers/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { DragSession } from '../../../core/drag/drag-session';

const user = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin: false };
const base = '/api/v1/projects/5';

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

interface Data {
  sprints?: ReturnType<typeof sprint>[];
  stories?: ReturnType<typeof story>[];
  tasks?: ReturnType<typeof task>[];
  columns?: ReturnType<typeof boardColumns>;
  /** Tasks of one sprint, instead of `tasks` for every sprint. */
  bySprint?: Record<number, ReturnType<typeof task>[]>;
  /** Single reads by path below the project (`tasks/9`): the item, or an error status. */
  items?: Record<string, object | number>;
  /** Rows of sprint tasks shown by the project's preferences (both by default). */
  rows?: { displayUrgentTasks: boolean; displayRecurrentTasks: boolean };
}

describe('ProjectBoard', () => {
  let fixture: ComponentFixture<ProjectBoard>;
  let http: HttpTestingController;
  let context: ProjectContext;
  const dialogOpen = vi.fn((..._args: unknown[]): Observable<unknown> => of(true));
  const notify = vi.fn((..._args: unknown[]): Observable<unknown> => of(undefined));
  let events: FakeEvents;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);
  const portal = (testid: string): HTMLElement | null =>
    document.body.querySelector(`[data-testid="${testid}"]`);

  const running = sprint({
    id: 21,
    state: 'IN_PROGRESS',
    remainingTime: 6,
    initialRemainingTime: 10,
  });
  const defaults: Data = {
    sprints: [running],
    stories: [story({ id: 10, uid: 1, state: 'IN_PROGRESS', sprintId: 21 })],
    tasks: [
      task({ id: 100, uid: 1, storyId: 10, state: 'TODO', rank: 1, name: 'First' }),
      task({ id: 101, uid: 2, storyId: 10, state: 'TODO', rank: 2, name: 'Second' }),
      task({ id: 102, uid: 3, storyId: 10, state: 'DONE', rank: 1, name: 'Third' }),
      task({ id: 103, uid: 4, storyId: null, type: 'URGENT', sprintId: 21, name: 'Fire' }),
    ],
  };

  function answer(data: Data): void {
    const sprints = data.sprints ?? defaults.sprints!;
    for (const req of http.match(() => true)) {
      if (req.cancelled) {
        continue;
      }
      const url = req.request.urlWithParams;
      if (url === `${base}/sprints`) {
        req.flush(sprints);
      } else if (url.startsWith(`${base}/sprints/`) && url.endsWith('/tasks')) {
        const id = Number(url.split('/').at(-2));
        req.flush(data.bySprint?.[id] ?? data.tasks ?? defaults.tasks!);
      } else if (data.items && url.slice(base.length + 1) in data.items) {
        const item = data.items[url.slice(base.length + 1)];
        if (typeof item === 'number') {
          req.flush({ code: 'TASK_NOT_FOUND' }, { status: item, statusText: 'Error' });
        } else {
          req.flush(item);
        }
      } else if (url.startsWith(`${base}/sprints/`)) {
        const id = Number(url.split('/').pop());
        req.flush(sprints.find((s) => s.id === id) ?? sprints[0]);
      } else if (url.startsWith(`${base}/stories?`)) {
        req.flush(data.stories ?? defaults.stories!);
      } else if (url === `${base}/releases`) {
        req.flush([release({ id: 1, name: 'Alpha' }), release({ id: 2, name: 'Beta' })]);
      } else if (url === `${base}/features`) {
        req.flush([feature()]);
      } else if (url === `${base}/preferences`) {
        req.flush(data.rows ?? { displayUrgentTasks: true, displayRecurrentTasks: true });
      } else if (url === `${base}/board-columns?board=SCRUM`) {
        req.flush(data.columns ?? boardColumns());
      } else {
        req.flush(null);
      }
    }
  }

  async function settle(data: Data = {}): Promise<void> {
    for (let i = 0; i < 3; i++) {
      answer(data);
      await fixture.whenStable();
    }
  }

  async function start(roles: ProjectRole[], overrides: Partial<Project> = {}, url?: string) {
    dialogOpen.mockClear();
    notify.mockClear();
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ProjectBoard,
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
        { provide: TuiNotificationService, useValue: { open: notify } },
        { provide: TuiDialogService, useValue: { open: dialogOpen } },
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    context = TestBed.inject(ProjectContext);
    TestBed.inject(Auth).me.set(user);
    context.set(project(roles, overrides));
    if (url) {
      await TestBed.inject(Router).navigateByUrl(url);
    }
    fixture = TestBed.createComponent(ProjectBoard);
    mountPortals();
    await fixture.whenStable();
  }

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    flushFollowers(http);
    flushRepositories(http);
    flushMembers(http);
    http.verify();
  });

  it('hides the rows of sprint tasks the project does not show', async () => {
    await start(['TEAM_MEMBER']);
    await settle({ rows: { displayUrgentTasks: false, displayRecurrentTasks: true } });
    expect(query('kn-board-row-URGENT')).toBeNull();
    expect(query('kn-board-row-RECURRENT')).toBeTruthy();
    expect(query('kn-board-row-story-10')).toBeTruthy();
  });

  it('shows the skeleton, then the story rows, sprint rows and columns', async () => {
    await start(['TEAM_MEMBER']);
    expect(query('kn-project-board-loading')).toBeTruthy();
    await settle();
    expect(query('kn-project-board-loading')).toBeNull();
    expect(query('kn-board-row-story-10')).toBeTruthy();
    expect(query('kn-board-row-URGENT')).toBeTruthy();
    expect(query('kn-board-row-RECURRENT')).toBeTruthy();
    expect(query('kn-board-cell-story-10-TODO')?.querySelectorAll('kn-task-card').length).toBe(2);
    expect(query('kn-board-cell-story-10-DONE')?.querySelectorAll('kn-task-card').length).toBe(1);
    expect(query('kn-board-cell-URGENT-TODO')?.textContent).toContain('Fire');
    expect(query('kn-project-board-goal')?.textContent).toContain('Login');
    expect(query('kn-project-board-remaining')?.textContent).toContain(
      'planning.sprints.remaining',
    );
    expect(query('kn-project-board-days-left')).toBeTruthy();
  });

  it('shows the remaining time with its baseline once recorded', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    expect(query('kn-project-board-remaining')?.textContent).not.toContain('remainingOnly');
  });

  it('shows the remaining time alone without a baseline', async () => {
    const noBaseline = sprint({
      id: 21,
      state: 'IN_PROGRESS',
      remainingTime: 10,
      initialRemainingTime: 0,
    });
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [noBaseline] });
    expect(query('kn-project-board-remaining')?.textContent).toContain(
      'planning.sprints.remainingOnly',
    );
    expect(query('kn-project-board-progress')).toBeNull();
  });

  it('opens on the sprint of the ?sprint= link, else on the default one', async () => {
    const next = sprint({ id: 22, startDate: '2026-02-01', state: 'WAIT', index: 2, ref: 'S2' });
    await start(['TEAM_MEMBER'], {}, '/?sprint=22');
    await settle({ sprints: [running, next] });
    expect(
      (fixture.componentInstance as unknown as { selectedSprintId(): number }).selectedSprintId(),
    ).toBe(22);
  });

  it('lists sprint options with their state and dates', async () => {
    const next = sprint({ id: 22, startDate: '2026-02-01', state: 'WAIT', index: 2, ref: 'S2' });
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [running, next] });
    query('kn-project-board-sprint-button')?.click();
    await fixture.whenStable();
    await settlePortals();
    const option = portal('kn-project-board-sprint-option-22');
    expect(option?.textContent).toContain('planning.state.WAIT');
    expect(option?.textContent).toMatch(/2026/);
    expect(portal('kn-project-board-sprint-option-21')?.getAttribute('aria-current')).toBe('true');
    expect(option?.hasAttribute('aria-current')).toBe(false);
  });

  it('names the sprint in a title menu button, grouped by release in the menu', async () => {
    const other = sprint({
      id: 31,
      releaseId: 2,
      startDate: '2026-04-01',
      state: 'WAIT',
      index: 1,
    });
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [running, other] });
    const button = query('kn-project-board-sprint-button')!;
    expect(button.closest('h1')?.getAttribute('data-testid')).toBe('kn-project-board-title');
    expect(button.textContent?.trim()).toBe('planning.sprints.title');
    expect(button.getAttribute('aria-label')).toBe('board.sprint.switch');
    expect(query('kn-project-board-goal')?.textContent).toContain('Login');
    button.click();
    await fixture.whenStable();
    await settlePortals();
    const groups = Array.from(document.body.querySelectorAll('tui-opt-group'));
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Alpha', 'Beta']);
    expect(groups[0].querySelector('.group-label')?.textContent?.trim()).toBe('Alpha');
    expect(
      groups[1].querySelector('[data-testid="kn-project-board-sprint-option-31"]'),
    ).toBeTruthy();
  });

  it('loads the sprint picked in the menu and gives the focus back to the button', async () => {
    const next = sprint({ id: 22, startDate: '2026-02-01', state: 'WAIT', index: 2, ref: 'S2' });
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [running, next] });
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    const button = query('kn-project-board-sprint-button')!;
    button.click();
    await fixture.whenStable();
    await settlePortals();
    portal('kn-project-board-sprint-option-22')!.click();
    await fixture.whenStable();
    await settlePortals();
    expect(portal('kn-project-board-sprint-menu')).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(query('kn-project-board-loading')).toBeTruthy();
    await settle({ sprints: [running, next], bySprint: { 22: [] } });
    expect(
      (fixture.componentInstance as unknown as { selectedSprintId(): number }).selectedSprintId(),
    ).toBe(22);
    expect(query('kn-project-board-sprint-state')?.textContent).toContain('planning.state.WAIT');
  });

  it('filters the tasks from a menu that counts them per filter', async () => {
    await start(['TEAM_MEMBER']);
    await settle({
      tasks: [
        task({ id: 100, uid: 1, storyId: 10, name: 'Mine', responsible: user }),
        task({ id: 101, uid: 2, storyId: 10, name: 'Free', responsible: null }),
        task({ id: 102, uid: 3, storyId: 10, name: 'Stuck', responsible: null, blocked: true }),
      ],
    });
    const filter = query('kn-project-board-filter')!;
    expect(filter.textContent).toContain('board.filter.ALL');
    expect(filter.textContent).toContain('(3)');
    filter.click();
    await fixture.whenStable();
    await settlePortals();
    expect(portal('kn-project-board-filter-MINE')?.textContent).toContain('(1)');
    expect(portal('kn-project-board-filter-FREE')?.textContent).toContain('(2)');
    expect(portal('kn-project-board-filter-BLOCKED')?.textContent).toContain('(1)');
    portal('kn-project-board-filter-FREE')!.click();
    await fixture.whenStable();
    const names = Array.from(
      query('kn-board-cell-story-10-TODO')!.querySelectorAll('kn-task-card'),
      (card) => card.textContent,
    ).join(' ');
    expect(names).toContain('Free');
    expect(names).toContain('Stuck');
    expect(names).not.toContain('Mine');
    expect(query('kn-project-board-filter')?.textContent).toContain('(2)');
  });

  it('narrows the cards with the toolbar search and the responsible avatars', async () => {
    const ann = { id: 9, username: 'ann', firstName: 'Ann', lastName: 'Lee' };
    await start(['TEAM_MEMBER']);
    await settle({
      tasks: [
        task({ id: 100, uid: 1, storyId: 10, name: 'Login form', responsible: user }),
        task({ id: 101, uid: 2, storyId: 10, name: 'Logout', responsible: ann }),
        task({ id: 102, uid: 3, storyId: 10, name: 'Docs', responsible: null }),
      ],
    });
    const names = () =>
      Array.from(
        query('kn-board-cell-story-10-TODO')!.querySelectorAll('kn-task-card'),
        (card) => card.textContent ?? '',
      ).join(' ');
    const search = query('kn-project-board-search-input') as HTMLInputElement;
    search.value = 'log';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(names()).toContain('Login form');
    expect(names()).toContain('Logout');
    expect(names()).not.toContain('Docs');

    query(`kn-project-board-member-filter-${ann.id}`)!.click();
    await fixture.whenStable();
    expect(names()).toContain('Logout');
    expect(names()).not.toContain('Login form');

    search.value = '';
    search.dispatchEvent(new Event('input'));
    query(`kn-project-board-member-filter-${ann.id}`)!.click();
    await fixture.whenStable();
    expect(names()).toContain('Docs');
  });

  it('orders cards by rank inside a cell', async () => {
    await start(['TEAM_MEMBER']);
    await settle({
      tasks: [
        task({ id: 100, uid: 1, rank: 2, name: 'Later' }),
        task({ id: 101, uid: 2, rank: 1, name: 'Sooner' }),
      ],
    });
    const names = Array.from(
      query('kn-board-cell-story-10-TODO')!.querySelectorAll('kn-task-card'),
    ).map((card) => card.textContent);
    expect(names[0]).toContain('Sooner');
    expect(names[1]).toContain('Later');
  });

  it('folds the done tasks of a done story behind a show button, then hides them again', async () => {
    await start(['TEAM_MEMBER']);
    await settle({
      stories: [story({ id: 10, uid: 1, state: 'DONE', sprintId: 21 })],
    });
    const cell = () => query('kn-board-cell-story-10-DONE')!;
    expect(cell().querySelectorAll('kn-task-card').length).toBe(0);
    expect(query('kn-board-cell-story-10-show-done')?.textContent).toContain('board.showDoneOne');
    (query('kn-board-cell-story-10-show-done') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(cell().querySelectorAll('kn-task-card').length).toBe(1);
    (query('kn-board-cell-story-10-hide-done') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(query('kn-board-cell-story-10-show-done')).toBeTruthy();
  });

  it('copies the recurrent tasks of the previous sprint from the Recurrent lane', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    (query('kn-board-RECURRENT-copy') as HTMLButtonElement).click();
    http
      .expectOne({ method: 'POST', url: `${base}/sprints/21/tasks/copy-recurrent` })
      .flush([task({ id: 200, type: 'RECURRENT' })]);
    await settle();
    expect(query('kn-project-board-announcer')?.textContent).toContain('board.copiedRecurrent');
  });

  it('selects the in-progress sprint by default, else the next waiting one', async () => {
    const waiting = sprint({ id: 20, startDate: '2025-12-01', state: 'DONE', index: 0 });
    const next = sprint({ id: 22, startDate: '2026-02-01', state: 'WAIT', index: 2, ref: 'S2' });
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [waiting, running, next] });
    expect(query('kn-project-board-sprint-state')?.textContent).toContain(
      'planning.state.IN_PROGRESS',
    );
    TestBed.resetTestingModule();
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [waiting, next] });
    expect(query('kn-project-board-sprint-state')?.textContent).toContain('planning.state.WAIT');
  });

  it('defaults to the running sprint, else the next waiting one, else the last done one', () => {
    const done1 = sprint({ id: 1, startDate: '2026-01-01', state: 'DONE' });
    const done2 = sprint({ id: 2, startDate: '2026-02-01', state: 'DONE' });
    const wait3 = sprint({ id: 3, startDate: '2026-03-01', state: 'WAIT' });
    const wait4 = sprint({ id: 4, startDate: '2026-04-01', state: 'WAIT' });
    const live = sprint({ id: 5, startDate: '2026-02-15', state: 'IN_PROGRESS' });
    expect(defaultBoardSprint([done1, done2, live, wait3, wait4])?.id).toBe(5);
    expect(defaultBoardSprint([done1, done2, wait3, wait4])?.id).toBe(3);
    expect(defaultBoardSprint([done1, done2])?.id).toBe(2);
    expect(defaultBoardSprint([])).toBeNull();
  });

  it('offers write actions to a team member', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    expect(query('kn-board-story-1-add-task')).toBeTruthy();
    expect(query('kn-board-URGENT-add-task')).toBeTruthy();
    expect(query('kn-board-RECURRENT-add-task')).toBeTruthy();
    expect(
      query('kn-board-cell-story-10-TODO')?.querySelector(
        '[data-testid="kn-board-story-1-add-task"]',
      ),
    ).toBeTruthy();
    expect(query('kn-board-cell-story-10-DONE')?.querySelector('.add-card')).toBeNull();
    // The urgent lane has a task: the "+" note closes its To do cell. The empty recurrent lane is
    // one thin row, its add button in the lane header.
    expect(query('kn-board-URGENT-add-task')?.classList).toContain('add-card');
    expect(query('kn-board-row-URGENT')?.classList).not.toContain('empty-lane');
    expect(query('kn-board-row-RECURRENT')?.classList).toContain('empty-lane');
    expect(query('kn-board-RECURRENT-add-task')?.closest('.lane-actions')).toBeTruthy();
    expect(query('kn-board-row-RECURRENT')?.querySelector('.add-card')).toBeNull();
    expect(query('kn-task-card-1-menu')).toBeTruthy();
    expect(query('kn-board-story-1-done')).toBeNull();
  });

  it('offers story done to the product owner', async () => {
    await start(['PRODUCT_OWNER']);
    await settle();
    query('kn-board-story-1-done')?.click();
    await fixture.whenStable();
    const req = http.expectOne(`${base}/stories/10/done`);
    expect(req.request.method).toBe('POST');
    req.flush(story());
    await settle();
    expect(query('kn-project-board-announcer')?.textContent).toContain('board.story.markedDone');
  });

  it('confirms story done while tasks are open, and does nothing on cancel', async () => {
    await start(['PRODUCT_OWNER']);
    const open = story({
      id: 10,
      uid: 1,
      state: 'IN_PROGRESS',
      sprintId: 21,
      taskCount: 3,
      doneTaskCount: 1,
    });
    await settle({ stories: [open] });
    dialogOpen.mockClear();
    dialogOpen.mockReturnValueOnce(of(false));
    query('kn-board-story-1-done')?.click();
    await fixture.whenStable();
    expect(dialogOpen).toHaveBeenCalledTimes(1);
    expect((dialogOpen.mock.calls[0][1] as { label: string }).label).toBe(
      'backlog.detail.markDoneTitle',
    );
    http.expectNone(`${base}/stories/10/done`);

    dialogOpen.mockReturnValueOnce(of(true));
    query('kn-board-story-1-done')?.click();
    await fixture.whenStable();
    http.expectOne(`${base}/stories/10/done`).flush(story({ ...open, state: 'DONE' }));
    await settle();
  });

  it('offers the undone button on a done story', async () => {
    await start(['SCRUM_MASTER']);
    await settle({ stories: [story({ id: 10, uid: 1, state: 'DONE', sprintId: 21 })] });
    expect(query('kn-board-story-1-undone')).toBeTruthy();
    expect(query('kn-board-story-1-add-task')).toBeNull();
  });

  describe('story menu', () => {
    const menuIds = () =>
      [...document.body.querySelectorAll('[data-testid^="kn-board-story-1-menu-"]')].map((el) =>
        el.getAttribute('data-testid'),
      );
    async function openMenu(): Promise<void> {
      query('kn-board-story-1-menu')?.click();
      await fixture.whenStable();
      await settlePortals();
    }
    async function pick(action: string): Promise<void> {
      await openMenu();
      portal(`kn-board-story-1-menu-${action}`)?.click();
      await fixture.whenStable();
    }

    it('lists the actions of a story in progress in legacy order for the product owner', async () => {
      await start(['PRODUCT_OWNER']);
      await settle();
      await openMenu();
      expect(menuIds()).toEqual([
        'kn-board-story-1-menu-details',
        'kn-board-story-1-menu-done',
        'kn-board-story-1-menu-shiftToNext',
        'kn-board-story-1-menu-copy',
        'kn-board-story-1-menu-copyPermalink',
        'kn-board-story-1-menu-unplan',
      ]);
    });

    it('gives a team member copy but no sprint move', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      await openMenu();
      expect(menuIds()).toEqual([
        'kn-board-story-1-menu-details',
        'kn-board-story-1-menu-copy',
        'kn-board-story-1-menu-copyPermalink',
      ]);
    });

    it('keeps only the details and the permalink for a stakeholder', async () => {
      await start(['STAKEHOLDER']);
      await settle();
      await openMenu();
      expect(menuIds()).toEqual([
        'kn-board-story-1-menu-details',
        'kn-board-story-1-menu-copyPermalink',
      ]);
    });

    it('shifts the story to the next sprint', async () => {
      await start(['SCRUM_MASTER']);
      await settle();
      await pick('shiftToNext');
      const req = http.expectOne(`${base}/stories/10/shift-to-next`);
      expect(req.request.method).toBe('POST');
      req.flush(story());
      await settle();
      expect(query('kn-project-board-announcer')?.textContent).toContain('backlog.detail.shifted');
    });

    it('asks before taking a story in progress out of the sprint', async () => {
      await start(['SCRUM_MASTER']);
      await settle();
      dialogOpen.mockClear();
      dialogOpen.mockReturnValueOnce(of(false));
      await pick('unplan');
      expect((dialogOpen.mock.calls[0][1] as { label: string }).label).toBe(
        'backlog.detail.unplanTitle',
      );
      http.expectNone(`${base}/stories/10/unplan`);
      await pick('unplan');
      http.expectOne(`${base}/stories/10/unplan`).flush(story());
      await settle();
      expect(query('kn-project-board-announcer')?.textContent).toContain(
        'planning.story.unplanned',
      );
    });

    it('copies the story and announces the copy', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      await pick('copy');
      http.expectOne(`${base}/stories/10/copy`).flush(story({ id: 11, name: 'Copy' }));
      await fixture.whenStable();
      expect(query('kn-project-board-announcer')?.textContent).toContain('backlog.detail.copied');
    });

    it('copies the backlog permalink of the story', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      await start(['STAKEHOLDER']);
      await settle();
      await pick('copyPermalink');
      await fixture.whenStable();
      expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/projects\/KAN\/stories\/1$/));
      expect(query('kn-project-board-announcer')?.textContent).toContain(
        'backlog.detail.permalinkCopied',
      );
    });

    it('opens the details from the menu', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      await pick('details');
      http.expectOne(`${base}/stories/10`).flush(story({ id: 10 }));
      await fixture.whenStable();
      http.match(`${base}/stories/10/acceptance-tests`).forEach((req) => req.flush([]));
      expect(query('kn-story-detail')).toBeTruthy();
    });
  });

  it('is read only with a notice for a stakeholder', async () => {
    await start(['STAKEHOLDER'], { privateProject: true });
    await settle();
    expect(query('kn-project-board-readonly-notice')).toBeTruthy();
    expect(query('kn-board-story-1-add-task')).toBeNull();
    expect(query('kn-board-URGENT-add-task')).toBeNull();
    expect(query('kn-task-card-1-menu')).toBeNull();
    expect(query('kn-task-card-1-open')).toBeTruthy();
  });

  it('shows the archived notice and no write action', async () => {
    await start(['PRODUCT_OWNER'], { archived: true, owned: true });
    await settle();
    expect(query('kn-project-board-archived-notice')).toBeTruthy();
    expect(query('kn-board-story-1-add-task')).toBeNull();
    expect(query('kn-task-card-1-menu')).toBeNull();
  });

  it('explains that a waiting sprint cannot move tasks but still accepts new ones', async () => {
    await start(['TEAM_MEMBER']);
    await settle({ sprints: [sprint({ id: 21, state: 'WAIT' })] });
    expect(query('kn-project-board-not-running-notice')).toBeTruthy();
    // The card's menu keeps the task's own actions (take, copy, block, move to another story...),
    // without any move on the board.
    mountPortals();
    query('kn-task-card-1-menu')?.click();
    await settlePortals();
    expect(document.querySelector('[data-testid="kn-task-card-1-take"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="kn-task-card-1-moveToStory"]')).toBeTruthy();
    expect(
      document.querySelector(
        '[data-testid^="kn-task-card-1-move"]:not([data-testid="kn-task-card-1-moveToStory"])',
      ),
    ).toBeNull();
    expect(query('kn-board-story-1-add-task')).toBeTruthy();
  });

  it('is fully read only for a done sprint', async () => {
    await start(['PRODUCT_OWNER']);
    await settle({ sprints: [sprint({ id: 21, state: 'DONE' })] });
    expect(query('kn-project-board-done-notice')).toBeTruthy();
    expect(query('kn-board-story-1-add-task')).toBeNull();
    expect(query('kn-board-URGENT-add-task')).toBeNull();
    expect(query('kn-task-card-1-menu')).toBeNull();
  });

  it('shows the empty state without sprint', async () => {
    await start(['PRODUCT_OWNER']);
    await settle({ sprints: [] });
    expect(query('kn-project-board-empty')).toBeTruthy();
    expect(query('kn-project-board-empty-planning-link')).toBeTruthy();
  });

  it('shows a story-less hint', async () => {
    await start(['PRODUCT_OWNER']);
    await settle({ stories: [], tasks: [] });
    expect(query('kn-project-board-no-stories')).toBeTruthy();
    expect(query('kn-board-row-URGENT')).toBeTruthy();
  });

  it('shows an error with retry that reloads', async () => {
    await start(['TEAM_MEMBER']);
    http
      .expectOne(`${base}/sprints`)
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(query('kn-project-board-error')).toBeTruthy();
    query('kn-project-board-retry-button')?.click();
    await fixture.whenStable();
    await settle();
    expect(query('kn-project-board-error')).toBeNull();
    expect(query('kn-board-row-story-10')).toBeTruthy();
  });

  it('opens the task and the story in the details panel', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    query('kn-task-card-1-open')?.click();
    await fixture.whenStable();
    http.expectOne(`${base}/tasks/100`).flush(task({ id: 100 }));
    await fixture.whenStable();
    await settlePortals();
    expect(query('kn-task-detail')).toBeTruthy();
    expect(query('kn-task-card-1')?.classList).toContain('selected');
    expect(query('kn-board-row-story-10')?.classList).not.toContain('selected');
    expect(reveal().knRevealSelected()).toBe('task-100');
    expect(reveal().knRevealTarget()).toContain('.row.selected .story-open');
    query('kn-board-story-1-open')?.click();
    await fixture.whenStable();
    http.expectOne(`${base}/stories/10`).flush(story({ id: 10 }));
    await fixture.whenStable();
    await settlePortals();
    http.match(`${base}/stories/10/acceptance-tests`).forEach((req) => req.flush([]));
    expect(query('kn-story-detail')).toBeTruthy();
    expect(query('kn-task-detail')).toBeNull();
    expect(query('kn-board-row-story-10')?.classList).toContain('selected');
    expect(query('kn-task-card-1')?.classList).not.toContain('selected');
    // A story and a task can share an id: the kind is part of the reveal key.
    expect(reveal().knRevealSelected()).toBe('story-10');
  });

  const reveal = () =>
    fixture.debugElement.query(By.directive(RevealSelected)).injector.get(RevealSelected);

  it('moves a task to another column from the keyboard menu', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    query('kn-task-card-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    portal('kn-task-card-1-move-IN_PROGRESS')?.click();
    await fixture.whenStable();
    const req = http.expectOne(`${base}/tasks/100/state`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ state: 'IN_PROGRESS', columnId: 901 });
    req.flush(task({ id: 100, state: 'IN_PROGRESS' }));
    await settle();
    expect(query('kn-project-board-announcer')?.textContent).toContain('board.task.moved');
  });

  it('puts the focus back on the moved card menu after a keyboard move', async () => {
    await start(['TEAM_MEMBER']);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await settle();
    query('kn-task-card-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    portal('kn-task-card-1-move-IN_PROGRESS')?.click();
    await fixture.whenStable();
    http.expectOne(`${base}/tasks/100/state`).flush(task({ id: 100, state: 'IN_PROGRESS' }));
    await settle({
      tasks: [task({ id: 100, uid: 1, storyId: 10, state: 'IN_PROGRESS', rank: 1, name: 'First' })],
    });
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(query('kn-task-card-1-menu'));
  });

  it('gives the focus to a neighbour once a card is deleted from its menu', async () => {
    await start(['SCRUM_MASTER']);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await settle();
    query('kn-task-card-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    portal('kn-task-card-1-remove')?.click();
    await fixture.whenStable();
    http.expectOne({ method: 'DELETE', url: `${base}/tasks/100` }).flush(null);
    await settle({
      tasks: [task({ id: 101, uid: 2, storyId: 10, state: 'TODO', rank: 2, name: 'Second' })],
    });
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(query('kn-task-card-2-open'));
  });

  it('reorders inside a column with the move down item', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    query('kn-task-card-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    portal('kn-task-card-1-down')?.click();
    await fixture.whenStable();
    const req = http.expectOne(`${base}/tasks/100/rank`);
    expect(req.request.body).toEqual({ rank: 2 });
    const names = Array.from(
      query('kn-board-cell-story-10-TODO')!.querySelectorAll('kn-task-card'),
    ).map((card) => card.textContent);
    expect(names[0]).toContain('Second');
    req.flush([]);
    await settle();
  });

  it('reloads and announces the translated error when a move is refused', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    query('kn-task-card-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    portal('kn-task-card-1-move-DONE')?.click();
    await fixture.whenStable();
    http
      .expectOne(`${base}/tasks/100/state`)
      .flush({ code: 'SPRINT_NOT_IN_PROGRESS' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(query('kn-project-board-announcer')?.textContent).toContain('errors');
    expect(query('kn-board-row-story-10')).toBeTruthy();
  });

  it('opens the creation dialog for a story and for a sprint-level row', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    dialogOpen.mockReturnValue(of(task({ id: 200, uid: 9 })));
    query('kn-board-story-1-add-task')?.click();
    await fixture.whenStable();
    const [, storyOptions] = dialogOpen.mock.calls[0] as unknown as [
      unknown,
      { data: { storyId: number | null; type: string | null } },
    ];
    expect(storyOptions.data.storyId).toBe(10);
    await settle();
    query('kn-board-URGENT-add-task')?.click();
    await fixture.whenStable();
    const [, rowOptions] = dialogOpen.mock.calls[1] as unknown as [
      unknown,
      { data: { storyId: number | null; type: string | null } },
    ];
    expect(rowOptions.data).toMatchObject({ storyId: null, type: 'URGENT' });
    await settle();
  });

  describe('move to another row', () => {
    const twoStories: Data = {
      stories: [
        story({ id: 10, uid: 1, state: 'IN_PROGRESS', sprintId: 21 }),
        story({ id: 11, uid: 2, state: 'IN_PROGRESS', sprintId: 21 }),
        story({ id: 12, uid: 3, state: 'DONE', sprintId: 21 }),
      ],
    };
    const taskOf = (id: number) => defaults.tasks!.find((value) => value.id === id)!;

    async function openMenu(uid: number): Promise<void> {
      query(`kn-task-card-${uid}-menu`)?.click();
      await fixture.whenStable();
      await settlePortals();
    }

    it('offers the lanes and the open stories, not the done ones nor its own row', async () => {
      await start(['TEAM_MEMBER']);
      await settle(twoStories);
      await openMenu(1);
      expect(portal('kn-task-card-1-move-row-URGENT')).toBeTruthy();
      expect(portal('kn-task-card-1-move-row-RECURRENT')).toBeTruthy();
      expect(portal('kn-task-card-1-move-row-story-11')).toBeTruthy();
      expect(portal('kn-task-card-1-move-row-story-12')).toBeNull();
      expect(portal('kn-task-card-1-move-row-story-10')).toBeNull();
    });

    it('moves a task into a lane from the keyboard menu and announces it', async () => {
      await start(['TEAM_MEMBER']);
      await settle(twoStories);
      await openMenu(1);
      portal('kn-task-card-1-move-row-URGENT')?.click();
      await fixture.whenStable();
      const req = http.expectOne(`${base}/tasks/100/state`);
      expect(req.request.body).toEqual({ state: 'TODO', columnId: 900, type: 'URGENT' });
      req.flush(task({ id: 100, type: 'URGENT', storyId: null }));
      await settle(twoStories);
      expect(query('kn-project-board-announcer')?.textContent).toContain('board.task.movedToRow');
    });

    it('moves a task into another story row when dropped there, and reverts on error', async () => {
      await start(['TEAM_MEMBER']);
      await settle(twoStories);
      const board = fixture.componentInstance as unknown as {
        onDrop: (event: unknown) => void;
        tasks: () => ReturnType<typeof task>[];
      };
      const cell = (row: string, column: number, storyId: number) => ({
        row,
        column,
        state: 'TODO',
        storyId,
        storyDone: false,
      });
      board.onDrop({
        item: { data: taskOf(100) },
        previousContainer: { data: cell('story-10', 900, 10) },
        container: { data: cell('story-11', 900, 11) },
        currentIndex: 0,
      });
      expect(board.tasks().find((value) => value.id === 100)).toMatchObject({ storyId: 11 });
      const req = http.expectOne(`${base}/tasks/100/state`);
      expect(req.request.body).toEqual({ state: 'TODO', rank: 1, columnId: 900, storyId: 11 });
      req.flush({ code: 'STORY_NOT_IN_SPRINT' }, { status: 409, statusText: 'Conflict' });
      expect(board.tasks().find((value) => value.id === 100)).toMatchObject({ storyId: 10 });
      await settle(twoStories);
    });

    it('refuses a drop into a done story and out of a done story', async () => {
      await start(['PRODUCT_OWNER']);
      await settle(twoStories);
      const from = { row: 'story-10', column: 900, state: 'TODO', storyId: 10 };
      const doneRow = { row: 'story-12', column: 900, state: 'TODO', storyId: 12, storyDone: true };
      const predicate = (
        fixture.componentInstance as unknown as {
          enterPredicate: (drag: unknown, drop: unknown) => boolean;
        }
      ).enterPredicate;
      const drag = (origin: unknown) => ({ data: taskOf(100), dropContainer: { data: origin } });
      expect(predicate(drag(from), { data: doneRow })).toBe(false);
      expect(predicate(drag(doneRow), { data: { ...from, row: 'URGENT', lane: 'URGENT' } })).toBe(
        false,
      );
      expect(predicate(drag(from), { data: { ...from, row: 'story-11', storyId: 11 } })).toBe(true);
    });
  });

  describe('drop rules', () => {
    const predicate = () =>
      (
        fixture.componentInstance as unknown as {
          enterPredicate: (drag: unknown, drop: unknown) => boolean;
        }
      ).enterPredicate;
    const drag = (value: ReturnType<typeof task>, from: unknown) => ({
      data: value,
      dropContainer: { data: from },
    });

    it('accepts a move inside the same row when the user may change the state', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      const value = defaults.tasks![0];
      const from = { row: 'story-10', column: 900, state: 'TODO' };
      expect(
        predicate()(drag(value, from), { data: { row: 'story-10', column: 902, state: 'DONE' } }),
      ).toBe(true);
      expect(predicate()(drag(value, from), { data: { row: 'URGENT', state: 'DONE' } })).toBe(
        false,
      );
    });

    it('rejects the move of a task assigned to someone else', async () => {
      await start(['TEAM_MEMBER']);
      const foreign = task({
        id: 100,
        storyId: 10,
        responsible: { id: 2, username: 'o', firstName: 'O', lastName: 'O' },
        creator: { id: 2, username: 'o', firstName: 'O', lastName: 'O' },
      });
      await settle({ tasks: [foreign] });
      const from = { row: 'story-10', column: 900, state: 'TODO' };
      expect(
        predicate()(drag(foreign, from), { data: { row: 'story-10', column: 902, state: 'DONE' } }),
      ).toBe(false);
    });

    it('rejects every drop when the sprint is not in progress', async () => {
      await start(['PRODUCT_OWNER']);
      await settle({ sprints: [sprint({ id: 21, state: 'WAIT' })] });
      const from = { row: 'story-10', column: 900, state: 'TODO' };
      expect(
        predicate()(drag(defaults.tasks![0], from), {
          data: { row: 'story-10', column: 902, state: 'DONE' },
        }),
      ).toBe(false);
    });
  });

  describe('details in the URL', () => {
    const router = () => TestBed.inject(Router);
    const selectedSprint = () =>
      (fixture.componentInstance as unknown as { selectedSprintId(): number }).selectedSprintId();
    const items = { 'tasks/100': defaults.tasks![0], 'tasks/101': defaults.tasks![1] };

    it('names the shown sprint by its reference, also when the link gave its id', async () => {
      await start(['TEAM_MEMBER'], {}, '/?sprint=21');
      await settle();
      expect(selectedSprint()).toBe(21);
      expect(router().url).toBe('/?sprint=S1');
    });

    it('puts the open task or story in the URL and removes it on close', async () => {
      await start(['TEAM_MEMBER'], {}, '/?sprint=S1');
      await settle();
      query('kn-task-card-1-open')?.click();
      await fixture.whenStable();
      http.expectOne(`${base}/tasks/100`).flush(defaults.tasks![0]);
      await fixture.whenStable();
      expect(router().url).toBe('/?sprint=S1&task=100');

      query('kn-board-story-1-open')?.click();
      await fixture.whenStable();
      http.expectOne(`${base}/stories/10`).flush(story({ id: 10 }));
      await fixture.whenStable();
      http.match(`${base}/stories/10/acceptance-tests`).forEach((req) => req.flush([]));
      expect(router().url).toBe('/?sprint=S1&story=10');

      query('kn-story-detail-close-button')?.click();
      await fixture.whenStable();
      expect(router().url).toBe('/?sprint=S1');
      expect(query('kn-story-detail')).toBeNull();
    });

    it('opens the story on the tab of the clicked lane counter', async () => {
      await start(['TEAM_MEMBER'], {}, '/?sprint=S1');
      await settle();
      query('kn-board-story-1-comments')?.click();
      await fixture.whenStable();
      http.expectOne(`${base}/stories/10`).flush(story({ id: 10 }));
      await fixture.whenStable();
      http.match(`${base}/stories/10/acceptance-tests`).forEach((req) => req.flush([]));
      expect(router().url).toBe('/?sprint=S1&story=10&tab=comments');
    });

    it('opens the task of a link on its tab, and follows Back and Forward', async () => {
      await start(['TEAM_MEMBER'], {}, '/?task=101&tab=comments');
      await settle({ items });
      await settlePortals();
      expect(query('kn-task-detail-name')?.textContent).toBe('Second');
      expect(query('kn-task-detail-tab-panel-comments')?.hidden).toBe(false);
      expect(router().url).toBe('/?task=101&tab=comments&sprint=S1');

      await router().navigateByUrl('/');
      await fixture.whenStable();
      expect(query('kn-task-detail')).toBeNull();
      await router().navigateByUrl('/?task=101');
      await fixture.whenStable();
      http.expectOne(`${base}/tasks/101`).flush(defaults.tasks![1]);
      await fixture.whenStable();
      expect(query('kn-task-detail-name')?.textContent).toBe('Second');
      expect(query('kn-task-detail-tab-panel-details')?.hidden).toBe(false);
    });

    it('selects the sprint of a linked task that is not on the board, then opens it', async () => {
      const next = sprint({ id: 22, startDate: '2026-02-01', state: 'WAIT', index: 2, ref: 'S2' });
      const elsewhere = task({
        id: 900,
        uid: 9,
        storyId: null,
        type: 'URGENT',
        sprintId: 22,
        name: 'Elsewhere',
      });
      const data: Data = {
        sprints: [running, next],
        bySprint: { 22: [elsewhere] },
        items: { 'tasks/900': elsewhere },
      };
      await start(['TEAM_MEMBER'], {}, '/?sprint=S1&task=900');
      await settle(data);
      answer(data);
      await fixture.whenStable();
      http.expectOne(`${base}/tasks/900`).flush(elsewhere);
      await fixture.whenStable();
      expect(selectedSprint()).toBe(22);
      expect(query('kn-task-detail-name')?.textContent).toBe('Elsewhere');
      expect(router().url).toBe('/?sprint=S2&task=900');
    });

    it('opens the task when both params are given, and drops the story one', async () => {
      await start(['TEAM_MEMBER'], {}, '/?story=10&task=101');
      await settle({ items });
      expect(router().url).toBe('/?task=101&sprint=S1');
      expect(query('kn-task-detail-name')?.textContent).toBe('Second');
      expect(query('kn-story-detail')).toBeNull();
    });

    it('reports a linked item it cannot show and cleans the URL', async () => {
      await start(['TEAM_MEMBER'], {}, '/?sprint=S1&task=950&tab=comments');
      const notify = vi.spyOn(TestBed.inject(TuiNotificationService), 'open');
      await settle({
        items: { 'tasks/950': 404, 'stories/55': story({ id: 55, sprintId: null }) },
      });
      expect(notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
      expect(router().url).toBe('/?sprint=S1');
      expect(query('kn-task-detail')).toBeNull();

      notify.mockClear();
      await router().navigateByUrl('/?story=55');
      await settle({ items: { 'stories/55': story({ id: 55, sprintId: null }) } });
      expect(notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
      expect(router().url).toBe('/');
      expect(query('kn-story-detail')).toBeNull();
      expect(selectedSprint()).toBe(21);
    });
  });

  describe('live events', () => {
    const logout = story({ id: 11, uid: 2, state: 'IN_PROGRESS', sprintId: 21, rank: 2 });
    const emit = async (type: string, id: number, item: object | null) => {
      events.emit(kanopEvent(type, { projectId: 5, id, item, actorId: 2 }));
      await fixture.whenStable();
    };
    const cards = (cell: string) =>
      Array.from(query(`kn-board-cell-${cell}`)?.querySelectorAll('kn-task-card') ?? []).map(
        (card) => card.textContent ?? '',
      );
    const storyRows = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll(
          '[data-testid^="kn-board-row-story-"]',
        ),
      ).map((row) => row.getAttribute('data-testid'));
    const first = (overrides: Partial<ReturnType<typeof task>>) =>
      task({ id: 100, uid: 1, storyId: 10, state: 'TODO', rank: 1, name: 'First', ...overrides });

    it('moves a task changed elsewhere to its new column, then to another story row', async () => {
      await start(['TEAM_MEMBER']);
      await settle({ stories: [defaults.stories![0], logout] });
      await emit('task.moved', 100, first({ state: 'IN_PROGRESS' }));
      expect(cards('story-10-IN_PROGRESS').join()).toContain('First');
      expect(cards('story-10-TODO').join()).not.toContain('First');
      await emit('task.moved', 100, first({ state: 'IN_PROGRESS', storyId: 11 }));
      expect(cards('story-11-IN_PROGRESS').join()).toContain('First');
      expect(cards('story-10-IN_PROGRESS')).toEqual([]);
    });

    it('adds a task created elsewhere, drops a deleted one and ignores other sprints', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      await emit('task.created', 104, task({ id: 104, uid: 5, rank: 3, name: 'Fresh' }));
      await emit('task.created', 105, task({ id: 105, uid: 6, sprintId: 22, name: 'Elsewhere' }));
      await emit('task.deleted', 101, null);
      const todo = cards('story-10-TODO').join();
      expect(todo).toContain('Fresh');
      expect(todo).not.toContain('Second');
      expect(todo).not.toContain('Elsewhere');
    });

    it('shows a story planned into the sprint at its rank and drops one planned out', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      const planned = story({ id: 12, uid: 3, state: 'PLANNED', sprintId: 21, rank: 1 });
      await emit('story.moved', 12, planned);
      await emit('story.ranked', 10, { ...defaults.stories![0], rank: 2 });
      expect(storyRows()).toEqual(['kn-board-row-story-12', 'kn-board-row-story-10']);
      await emit('story.moved', 10, { ...defaults.stories![0], sprintId: 22, state: 'PLANNED' });
      for (const id of [100, 101, 102]) {
        await emit('task.moved', id, first({ id, sprintId: 22 }));
      }
      expect(storyRows()).toEqual(['kn-board-row-story-12']);
      expect(cards('story-10-TODO')).toEqual([]);
    });

    it('refreshes the sprint header, then reads the board again on reset', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      await emit('sprint.updated', 21, { ...running, goal: 'Ship it' });
      expect(query('kn-project-board-goal')?.textContent).toContain('Ship it');
      events.emit(kanopEvent('reset'));
      await fixture.whenStable();
      http.expectOne(`${base}/sprints`).flush([running]);
      await settle();
      expect(query('kn-project-board-goal')?.textContent).toContain('Login');
    });

    it('applies a change received during a reload on top of its answer', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      events.emit(kanopEvent('reset'));
      await fixture.whenStable();
      await emit('task.moved', 100, first({ state: 'DONE' }));
      await settle();
      expect(cards('story-10-DONE').join()).toContain('First');
      expect(cards('story-10-TODO').join()).not.toContain('First');
    });

    it('keeps a drag undisturbed: the changes wait for the drop', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      const drag = TestBed.inject(DragSession);
      drag.start();
      await fixture.whenStable();
      await emit('task.moved', 100, first({ state: 'IN_PROGRESS' }));
      await emit('task.deleted', 101, null);
      expect(cards('story-10-TODO').join()).toContain('First');
      expect(cards('story-10-TODO').join()).toContain('Second');
      drag.stop();
      await fixture.whenStable();
      expect(cards('story-10-TODO')).toEqual([]);
      expect(cards('story-10-IN_PROGRESS').join()).toContain('First');
    });

    describe('open story', () => {
      const alice = {
        user: { id: 2, username: 'alice', firstName: 'Alice', lastName: 'Doe' },
        roles: ['TEAM_MEMBER'],
        source: null,
        teamRole: null,
        owner: false,
      };
      const nameInput = () => query('kn-story-detail-name-input') as HTMLTextAreaElement;
      // The panel reads the story's sprint for the planning rights.
      afterEach(() => http.match(`${base}/sprints/21`).forEach((req) => req.flush(running)));

      async function openStory() {
        await start(['PRODUCT_OWNER']);
        await settle();
        query('kn-board-story-1-open')?.click();
        await fixture.whenStable();
        http.expectOne(`${base}/stories/10`).flush(defaults.stories![0]);
        await fixture.whenStable();
        await settlePortals();
        http.match(`${base}/stories/10/acceptance-tests`).forEach((req) => req.flush([]));
      }

      it('names who changed the story being edited and keeps the typed text', async () => {
        await openStory();
        nameInput().value = 'My draft';
        nameInput().dispatchEvent(new Event('input'));
        await fixture.whenStable();
        await emit('story.updated', 10, { ...defaults.stories![0], name: 'Their name' });
        http.expectOne(`${base}/members`).flush([alice]);
        await fixture.whenStable();
        expect(nameInput().value).toBe('My draft');
        expect(query('kn-story-detail-remote-change')).toBeTruthy();
        expect(query('kn-board-row-story-10')?.textContent).toContain('Their name');
      });

      it('closes the story deleted elsewhere with a notice and cleans the URL', async () => {
        await openStory();
        expect(TestBed.inject(Router).url).toContain('story=10');
        await emit('story.deleted', 10, null);
        http.expectOne(`${base}/members`).flush([alice]);
        flushComments(http);
        flushDocBacklinks(http);
        flushFollowers(http);
        flushRepositories(http);
        await settle();
        expect(query('kn-story-detail')).toBeNull();
        expect(TestBed.inject(Router).url).not.toContain('story=');
        expect(notify).toHaveBeenCalledWith('live.deletedBy', { appearance: 'warning' });
      });
    });

    it('closes the open task with a notice when it leaves the sprint', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      query('kn-task-card-1-open')?.click();
      await fixture.whenStable();
      http.expectOne(`${base}/tasks/100`).flush(first({}));
      await fixture.whenStable();
      expect(query('kn-task-detail')).toBeTruthy();
      await emit('task.moved', 100, first({ sprintId: 22 }));
      expect(query('kn-task-detail')).toBeNull();
      expect(TestBed.inject(Router).url).not.toContain('task=');
      expect(notify).toHaveBeenCalledWith('board.live.taskLeft', { appearance: 'info' });
    });

    it('closes the open task of a story deleted elsewhere, with its tasks', async () => {
      await start(['TEAM_MEMBER']);
      await settle();
      query('kn-task-card-1-open')?.click();
      await fixture.whenStable();
      http.expectOne(`${base}/tasks/100`).flush(first({}));
      await fixture.whenStable();
      await emit('story.deleted', 10, null);
      expect(query('kn-task-detail')).toBeNull();
      expect(query('kn-board-row-story-10')).toBeNull();
      expect(query('kn-task-card-2')).toBeNull();
      expect(TestBed.inject(Router).url).not.toContain('task=');
      expect(notify).toHaveBeenCalledWith('live.deleted', { appearance: 'info' });
    });
  });

  it('links the header to the printable cards of the sprint shown', async () => {
    await start(['STAKEHOLDER']);
    await settle();
    expect(query('kn-board-print')?.getAttribute('href')).toMatch(
      /^\/projects\/KAN\/planning\/sprints\/S\d+\/print\?cards=tasks$/,
    );
  });

  it('opens the sprint charts from the header', async () => {
    await start(['TEAM_MEMBER']);
    await settle();
    query('kn-report-board-button')?.click();
    await fixture.whenStable();
    expect(dialogOpen).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ label: 'reports.open', size: 'l' }),
    );
  });
});
