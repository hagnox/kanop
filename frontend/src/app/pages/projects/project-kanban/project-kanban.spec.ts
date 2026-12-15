// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { boardColumns, story, task } from '../../../core/backlog/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { flushMembers } from '../../../core/project/testing';
import { Story, onKanbanBoard } from '../../../model/backlog';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Project, ProjectRole } from '../../../model/project';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { DragSession } from '../../../core/drag/drag-session';
import { CreateActions } from '../../../core/layout/create-actions/create-actions';
import { ProjectKanban, REORDER_DELAY_MS, kanbanCategory } from './project-kanban';

const base = '/api/v1/projects/5';

function project(roles: ProjectRole[]): Project {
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
  };
}

describe('ProjectKanban', () => {
  let fixture: ComponentFixture<ProjectKanban>;
  let http: HttpTestingController;
  const query = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const columns = boardColumns('KANBAN');
  let events: FakeEvents;

  async function start(
    roles: ProjectRole[],
    url?: string,
    stories: Story[] = [
      story({ id: 1, uid: 1, state: 'ESTIMATED' }),
      story({ id: 2, uid: 2, state: 'IN_PROGRESS', kanbanColumnId: columns[1].id }),
      story({ id: 3, uid: 3, state: 'DONE', kanbanColumnId: columns[0].id }),
    ],
  ): Promise<void> {
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ProjectKanban,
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
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'u',
      email: 'u@x.io',
      firstName: 'U',
      lastName: 'U',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(project(roles));
    if (url) {
      await TestBed.inject(Router).navigateByUrl(url);
    }
    fixture = TestBed.createComponent(ProjectKanban);
    mountPortals();
    await fixture.whenStable();
    http.expectOne(`${base}/board-columns?board=KANBAN`).flush(columns);
    http.expectOne(`${base}/kanban/stories`).flush(stories);
    http.expectOne(`${base}/features`).flush([]);
    await fixture.whenStable();
  }

  it('maps story states to column categories', () => {
    expect(kanbanCategory('ACCEPTED')).toBe('TODO');
    expect(kanbanCategory('ESTIMATED')).toBe('TODO');
    expect(kanbanCategory('IN_PROGRESS')).toBe('IN_PROGRESS');
    expect(kanbanCategory('DONE')).toBe('DONE');
  });

  it('shows accepted stories outside sprints only', () => {
    expect(onKanbanBoard(story({ state: 'ACCEPTED', sprintId: null }))).toBe(true);
    expect(onKanbanBoard(story({ state: 'DONE', sprintId: null }))).toBe(true);
    expect(onKanbanBoard(story({ state: 'SUGGESTED', sprintId: null }))).toBe(false);
    expect(onKanbanBoard(story({ state: 'IN_PROGRESS', sprintId: 4 }))).toBe(false);
  });

  it('places each story in its column, or the first column of its category', async () => {
    await start(['TEAM_MEMBER']);
    expect(
      query('kn-kanban-cell-TODO')?.querySelector('[data-testid="kn-kanban-story-1"]'),
    ).toBeTruthy();
    expect(
      query('kn-kanban-cell-IN_PROGRESS')?.querySelector('[data-testid="kn-kanban-story-2"]'),
    ).toBeTruthy();
    expect(
      query('kn-kanban-cell-DONE')?.querySelector('[data-testid="kn-kanban-story-3"]'),
    ).toBeTruthy();
  });

  it('moves a story to another column from the keyboard menu', async () => {
    await start(['TEAM_MEMBER']);
    query('kn-kanban-story-1-menu')!.click();
    await fixture.whenStable();
    await settlePortals();
    document
      .querySelector<HTMLButtonElement>('[data-testid="kn-kanban-story-1-move-IN_PROGRESS"]')!
      .click();
    const req = http.expectOne(`${base}/kanban/stories/1`);
    expect(req.request.body).toEqual({ columnId: columns[1].id, rank: 2 });
    req.flush(story({ id: 1, uid: 1, state: 'IN_PROGRESS' }));
  });

  it('keeps the column name apart from its badge so a long name ellipsizes instead of overlapping', async () => {
    await start(['TEAM_MEMBER']);
    const name = query('kn-kanban-column-TODO-name')!;
    const count = query('kn-kanban-column-TODO-count')!;

    expect(name.textContent?.trim()).toBeTruthy();
    expect(name.contains(count)).toBe(false);
    expect(count.textContent?.trim()).toBe('1');
  });

  describe('details in the URL', () => {
    const router = () => TestBed.inject(Router);
    const linked = task({ id: 50, uid: 5, storyId: 2, sprintId: null, name: 'Linked task' });

    async function flushStory(id: number): Promise<void> {
      http.expectOne(`${base}/stories/${id}`).flush(story({ id, uid: id, state: 'IN_PROGRESS' }));
      await fixture.whenStable();
      await settlePortals();
    }

    it('puts the open story in the URL and removes it on close', async () => {
      await start(['TEAM_MEMBER'], '/?x=1');
      query('kn-kanban-story-2-open')!.click();
      await fixture.whenStable();
      await flushStory(2);
      expect(router().url).toBe('/?x=1&story=2');
      query('kn-story-detail-close-button')!.click();
      await fixture.whenStable();
      expect(router().url).toBe('/?x=1');
      expect(query('kn-story-detail')).toBeNull();
    });

    it('opens the task of a link inside its story, and comes back to the story on close', async () => {
      await start(['TEAM_MEMBER'], '/?task=50&tab=comments');
      http.expectOne(`${base}/tasks/50`).flush(linked);
      await fixture.whenStable();
      await flushStory(2);
      http.expectOne(`${base}/tasks/50`).flush(linked);
      await fixture.whenStable();
      expect(query('kn-task-detail-name')?.textContent).toBe('Linked task');
      expect(query('kn-task-detail-tab-panel-comments')?.hidden).toBe(false);
      expect(router().url).toBe('/?task=50&tab=comments');

      query('kn-task-detail-close-button')!.click();
      await fixture.whenStable();
      expect(router().url).toBe('/?story=2');
      expect(query('kn-task-detail')).toBeNull();
      expect(query('kn-story-detail')).toBeTruthy();

      await router().navigateByUrl('/?task=50');
      await fixture.whenStable();
      http.expectOne(`${base}/tasks/50`).flush(linked);
      await fixture.whenStable();
      http.match(`${base}/tasks/50`).forEach((req) => req.flush(linked));
      await fixture.whenStable();
      expect(query('kn-task-detail-name')?.textContent).toBe('Linked task');
      await router().navigateByUrl('/');
      await fixture.whenStable();
      expect(query('kn-story-detail')).toBeNull();
    });

    it('reports a linked task it cannot read and cleans the URL', async () => {
      await start(['TEAM_MEMBER'], '/?task=51');
      const notify = vi.spyOn(TestBed.inject(TuiNotificationService), 'open');
      http
        .expectOne(`${base}/tasks/51`)
        .flush({ code: 'TASK_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
      expect(router().url).toBe('/');
      expect(query('kn-story-detail')).toBeNull();
    });

    it('refuses a linked story the board does not show', async () => {
      await start(['TEAM_MEMBER'], '/?story=77&tab=comments');
      const notify = vi.spyOn(TestBed.inject(TuiNotificationService), 'open');
      http
        .expectOne(base + '/stories/77')
        .flush(story({ id: 77, uid: 77, state: 'SUGGESTED', sprintId: null }));
      await fixture.whenStable();
      expect(notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
      expect(router().url).toBe('/');
      expect(query('kn-story-detail')).toBeNull();
    });

    it('opens the task when both params are given, and drops the story one', async () => {
      await start(['TEAM_MEMBER'], '/?story=1&task=50');
      expect(router().url).toBe('/?task=50');
      http.expectOne(base + '/tasks/50').flush(linked);
      await fixture.whenStable();
      await flushStory(2);
      http.match(base + '/tasks/50').forEach((req) => req.flush(linked));
      await fixture.whenStable();
      expect(query('kn-task-detail-name')?.textContent).toBe('Linked task');
    });
  });

  it('shows the board without move controls to a stakeholder', async () => {
    await start(['STAKEHOLDER']);
    expect(query('kn-kanban-story-1')).toBeTruthy();
    expect(query('kn-kanban-story-1-menu')).toBeNull();
    expect(query('kn-kanban-story-1-handle')).toBeNull();
  });

  it('keeps the stories of the picked creators, former members in the menu', async () => {
    const ann = { id: 7, username: 'ann', firstName: 'Ann', lastName: 'A' };
    const bob = { id: 8, username: 'bob', firstName: 'Bob', lastName: 'B' };
    await start(['TEAM_MEMBER'], undefined, [
      story({ id: 1, uid: 1, state: 'ESTIMATED', creator: ann }),
      story({ id: 2, uid: 2, state: 'ESTIMATED', creator: bob }),
    ]);
    flushMembers(http, [{ user: ann, roles: ['TEAM_MEMBER'] }] as never);
    await fixture.whenStable();
    expect(query('kn-project-kanban-member-filter-7')).toBeTruthy();
    expect(query('kn-project-kanban-member-filter-8')).toBeNull();
    expect(query('kn-project-kanban-member-filter-more')?.textContent).toContain('+1');

    query('kn-project-kanban-member-filter-7')!.click();
    await fixture.whenStable();
    expect(query('kn-kanban-story-1')).toBeTruthy();
    expect(query('kn-kanban-story-2')).toBeNull();
    expect(query('kn-kanban-column-TODO-count')?.textContent?.trim()).toBe('2');
    expect(query('kn-kanban-story-1')?.classList).toContain('cdk-drag-disabled');
    expect(query('kn-kanban-story-1-menu')).toBeTruthy();

    const page = fixture.componentInstance as unknown as {
      selectedId: { set(id: number): void };
      neighbour(step: -1 | 1): Story | null;
    };
    page.selectedId.set(1);
    expect(page.neighbour(1)).toBeNull();
  });

  it('creates a story from the header like the Create menu', async () => {
    await start(['TEAM_MEMBER']);
    const run = vi.fn();
    TestBed.inject(CreateActions).register(
      [{ id: 'story', label: 'story', icon: '@tui.plus', available: signal(true), run }],
      TestBed.inject(DestroyRef),
    );
    await fixture.whenStable();
    query('kn-project-kanban-create-story-button')!.click();
    expect(run).toHaveBeenCalledOnce();
  });

  describe('live events', () => {
    const emit = async (type: string, id: number, item: object | null) => {
      events.emit(kanopEvent(type, { projectId: 5, id, item, actorId: 2 }));
      await fixture.whenStable();
    };
    const notes = (key: string) =>
      Array.from(query(`kn-kanban-cell-${key}`)?.querySelectorAll('li[data-testid]') ?? []).map(
        (note) => note.getAttribute('data-testid'),
      );
    const afterReorderDelay = () => new Promise((done) => setTimeout(done, REORDER_DELAY_MS + 20));
    /** Answers the open reads of the board (cancelled ones skipped); returns how many were cancelled. */
    async function flushBoard(stories: ReturnType<typeof story>[]): Promise<number> {
      let cancelled = 0;
      const answer = (url: string, body: object) =>
        http.match(url).forEach((req) => (req.cancelled ? cancelled++ : req.flush(body)));
      answer(`${base}/board-columns?board=KANBAN`, columns);
      answer(`${base}/kanban/stories`, stories);
      answer(`${base}/features`, []);
      await fixture.whenStable();
      return cancelled;
    }

    it('moves a story changed elsewhere at once, then takes the column order of one read', async () => {
      await start(['TEAM_MEMBER']);
      const moved = story({ id: 1, uid: 1, state: 'IN_PROGRESS', kanbanColumnId: columns[1].id });
      await emit('story.moved', 1, moved);
      await emit('story.updated', 2, story({ id: 2, uid: 2, state: 'IN_PROGRESS' }));
      expect(notes('IN_PROGRESS')).toEqual(['kn-kanban-story-1', 'kn-kanban-story-2']);
      expect(notes('TODO')).toEqual([]);
      http.expectNone(`${base}/kanban/stories`);
      await afterReorderDelay();
      expect(await flushBoard([story({ id: 2, uid: 2, state: 'IN_PROGRESS' }), moved])).toBe(0);
      expect(notes('IN_PROGRESS')).toEqual(['kn-kanban-story-2', 'kn-kanban-story-1']);
    });

    it('adds a story that enters the board and drops the deleted and planned ones', async () => {
      await start(['TEAM_MEMBER']);
      await emit('story.updated', 4, story({ id: 4, uid: 4, state: 'ACCEPTED' }));
      await emit('story.deleted', 3, null);
      await emit('story.moved', 2, story({ id: 2, uid: 2, state: 'PLANNED', sprintId: 7 }));
      expect(notes('TODO')).toEqual(['kn-kanban-story-1', 'kn-kanban-story-4']);
      expect(notes('IN_PROGRESS')).toEqual([]);
      expect(notes('DONE')).toEqual([]);
      await afterReorderDelay();
      await flushBoard([]);
    });

    it('follows the Kanban columns changed elsewhere, not the task board ones', async () => {
      await start(['TEAM_MEMBER']);
      const review = {
        id: 960,
        board: 'KANBAN',
        name: 'Review',
        category: 'IN_PROGRESS',
        position: 3,
        wipLimit: 2,
      };
      await emit('boardColumn.created', 960, review);
      await emit('boardColumn.created', 961, { ...review, id: 961, board: 'SCRUM', name: 'Scrum' });
      expect(query('kn-kanban-column-960-name')?.textContent).toContain('Review');
      expect(query('kn-kanban-column-961-name')).toBeNull();
      await emit('boardColumn.deleted', 960, null);
      expect(query('kn-kanban-column-960-name')).toBeNull();
    });

    it('keeps a drag undisturbed: a move made elsewhere waits for the drop', async () => {
      await start(['TEAM_MEMBER']);
      const drag = TestBed.inject(DragSession);
      drag.start();
      await fixture.whenStable();
      const moved = story({ id: 1, uid: 1, state: 'IN_PROGRESS', kanbanColumnId: columns[1].id });
      await emit('story.moved', 1, moved);
      await afterReorderDelay();
      expect(notes('TODO')).toEqual(['kn-kanban-story-1']);
      http.expectNone(`${base}/kanban/stories`);
      drag.stop();
      await fixture.whenStable();
      expect(notes('IN_PROGRESS')).toEqual(['kn-kanban-story-1', 'kn-kanban-story-2']);
      await afterReorderDelay();
      await flushBoard([moved]);
    });

    it('closes the open story deleted elsewhere and cleans the URL', async () => {
      await start(['TEAM_MEMBER']);
      query('kn-kanban-story-2-open')!.click();
      await fixture.whenStable();
      http.expectOne(`${base}/stories/2`).flush(story({ id: 2, uid: 2, state: 'IN_PROGRESS' }));
      await fixture.whenStable();
      expect(TestBed.inject(Router).url).toContain('story=2');
      await emit('story.deleted', 2, null);
      http.match(`${base}/members`).forEach((req) => req.flush([]));
      await fixture.whenStable();
      expect(query('kn-story-detail')).toBeNull();
      expect(TestBed.inject(Router).url).not.toContain('story=');
      expect(notes('IN_PROGRESS')).toEqual([]);
    });

    it('lets the newest of overlapping board reads win (a refresh, then the order read)', async () => {
      await start(['TEAM_MEMBER']);
      const kanban = fixture.componentInstance as unknown as { refresh(): void };
      await emit('story.updated', 1, story({ id: 1, uid: 1, state: 'ESTIMATED', name: 'Renamed' }));
      kanban.refresh();
      await afterReorderDelay();
      const reads = http.match(`${base}/kanban/stories`);
      expect(reads.map((req) => req.cancelled)).toEqual([true, false]);
      reads[1].flush([story({ id: 6, uid: 6, state: 'ACCEPTED' })]);
      expect(await flushBoard([])).toBe(2);
      expect(notes('TODO')).toEqual(['kn-kanban-story-6']);
    });

    it('reads the whole board again on reset', async () => {
      await start(['TEAM_MEMBER']);
      events.emit(kanopEvent('reset'));
      await fixture.whenStable();
      http.expectOne(`${base}/board-columns?board=KANBAN`).flush(columns);
      http.expectOne(`${base}/kanban/stories`).flush([story({ id: 5, uid: 5, state: 'ACCEPTED' })]);
      http.expectOne(`${base}/features`).flush([]);
      await fixture.whenStable();
      expect(notes('TODO')).toEqual(['kn-kanban-story-5']);
    });
  });
});
