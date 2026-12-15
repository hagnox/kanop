// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Translation, TRANSLOCO_LOADER, TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { feature, release, sprint, story, task } from '../../../core/backlog/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { PrintCards, PrintScope, sortTasks } from './print-cards';

const project: Project = {
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: '2026-01-15',
  endDate: null,
  privateProject: true,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles: ['STAKEHOLDER'],
  owned: false,
  team: { id: 1, name: 'Team' },
};

describe('PrintCards', () => {
  let fixture: ComponentFixture<PrintCards>;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5';
  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);
  const all = (testid: string): HTMLElement[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testid}"]`),
    );

  async function render(
    scope: PrintScope,
    params: Record<string, string>,
    queryParams = {},
    providers: unknown[] = [],
  ) {
    await TestBed.configureTestingModule({
      imports: [
        PrintCards,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        ...(providers as []),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap(params)),
            queryParamMap: new BehaviorSubject(convertToParamMap(queryParams)),
            snapshot: {
              data: { printScope: scope },
              paramMap: convertToParamMap(params),
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set(project);
    fixture = TestBed.createComponent(PrintCards);
    fixture.detectChanges();
  }

  function answerShared(stories = [story()]) {
    http.expectOne(`${base}/stories`).flush(stories);
    http.expectOne(`${base}/features`).flush([feature({ id: 3, name: 'Login', color: '#ff0000' })]);
    http.expectOne(`${base}/preferences`).flush({ effectiveTimeZone: 'Asia/Tokyo' });
  }

  async function answerSprint(stories = [story()], tasks = [task()]) {
    http
      .expectOne(`${base}/sprints/S3`)
      .flush(sprint({ id: 21, index: 3, ref: 'S3', releaseId: 1 }));
    answerShared(stories);
    http.expectOne(`${base}/sprints/21/tasks`).flush(tasks);
    http.expectOne(`${base}/releases`).flush([release({ id: 1, name: 'R1' })]);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('prints the stories of the sprint by rank, then its tasks, story-less ones first', async () => {
    await render('sprint', { sprint: 'S3' });
    await answerSprint(
      [
        story({ id: 1, uid: 1, ref: 'KAN-1', sprintId: 21, rank: 2, name: 'Second' }),
        story({ id: 2, uid: 2, ref: 'KAN-2', sprintId: 21, rank: 1, name: 'First', featureId: 3 }),
        story({ id: 3, uid: 3, ref: 'KAN-3', sprintId: null, rank: 1, name: 'Elsewhere' }),
      ],
      [
        task({ id: 10, uid: 10, storyId: 1, rank: 1, name: 'Of second' }),
        task({ id: 11, uid: 11, storyId: 2, rank: 1, name: 'Of first' }),
        task({ id: 12, uid: 12, storyId: null, type: 'URGENT', rank: 5, name: 'Urgent' }),
      ],
    );
    expect(all('kn-print-story-name').map((el) => el.textContent?.trim())).toEqual([
      'First',
      'Second',
    ]);
    expect(all('kn-print-task-name').map((el) => el.textContent?.trim())).toEqual([
      'Urgent',
      'Of first',
      'Of second',
    ]);
    expect(query('kn-print-meta')?.textContent).toContain('R1');
    expect(query('kn-print-button')?.hasAttribute('disabled')).toBe(false);
  });

  it('keeps only the stories or only the tasks on demand', async () => {
    await render('sprint', { sprint: 'S3' }, { cards: 'stories' });
    await answerSprint([story({ sprintId: 21 })], [task()]);
    expect(all('kn-print-story')).toHaveLength(1);
    expect(all('kn-print-task')).toHaveLength(0);
  });

  it('says so and does not offer to print when the sprint has nothing', async () => {
    await render('sprint', { sprint: 'S3' });
    await answerSprint([story({ sprintId: null })], []);
    expect(query('kn-print-empty')?.textContent).toContain('print.empty.sprint');
    expect(query('kn-print-sheet')).toBeNull();
    expect(query('kn-print-button')?.hasAttribute('disabled')).toBe(true);
  });

  it('prints the stories of the backlog view of the link', async () => {
    await render('backlog', {}, { view: 'sandbox' });
    answerShared();
    http
      .expectOne(
        (request) =>
          request.url === `${base}/stories` && request.params.get('bucket') === 'SANDBOX',
      )
      .flush([story({ id: 7, name: 'Idea' })]);
    await fixture.whenStable();
    expect(all('kn-print-story-name').map((el) => el.textContent?.trim())).toEqual(['Idea']);
  });

  it('prints every story from the one project-wide read in the all view', async () => {
    await render('backlog', {}, { view: 'all' });
    answerShared([story({ id: 7, name: 'Idea' }), story({ id: 8, name: 'Done', state: 'DONE' })]);
    await fixture.whenStable();
    expect(all('kn-print-story-name').map((el) => el.textContent?.trim())).toEqual([
      'Idea',
      'Done',
    ]);
  });

  it('titles the backlog print once the translation has loaded', async () => {
    const translation = new Subject<Translation>();
    await render('backlog', {}, { view: 'backlog' }, [
      { provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => translation } },
    ]);
    translation.next({
      print: { backlogTitle: 'Cards of the backlog ({{ view }})' },
      backlog: { views: { backlog: 'Backlog' } },
    });
    translation.complete();
    answerShared();
    http.expectOne((request) => request.params.get('bucket') === 'BACKLOG').flush([]);
    await fixture.whenStable();
    expect(query('kn-print-title')?.textContent).toContain('Cards of the backlog (Backlog)');
  });

  it('says the sprint does not exist and links back to planning', async () => {
    await render('sprint', { sprint: 'S3' });
    http.expectOne(`${base}/sprints/S3`).flush(null, { status: 404, statusText: 'Not found' });
    await fixture.whenStable();
    expect(query('kn-print-not-found')).not.toBeNull();
    expect(query('kn-print-back')?.getAttribute('href')).toBe('/projects/KAN/planning');
    expect(query('kn-print-choice')).toBeNull();
  });

  it('offers to try again after a failed read', async () => {
    await render('sprint', { sprint: 'S3' });
    http.expectOne(`${base}/sprints/S3`).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(query('kn-print-failed')).not.toBeNull();
    query('kn-print-retry')!.click();
    TestBed.tick();
    await answerSprint([story({ sprintId: 21 })], []);
    expect(all('kn-print-story')).toHaveLength(1);
  });

  it('keeps only the backlog stories that match the filters of the link', async () => {
    await render('backlog', {}, { view: 'backlog', type: 'DEFECT' });
    answerShared();
    http
      .expectOne((request) => request.params.get('bucket') === 'BACKLOG')
      .flush([
        story({ id: 7, name: 'Crash', type: 'DEFECT' }),
        story({ id: 8, name: 'Feature', type: 'USER_STORY' }),
      ]);
    await fixture.whenStable();
    expect(all('kn-print-story-name').map((el) => el.textContent?.trim())).toEqual(['Crash']);
    expect(query('kn-print-filtered')).not.toBeNull();
  });

  it('names the applied filters on the sheet', async () => {
    const translation: Translation = {
      print: { filtered: 'Filters: {{ filters }}' },
      backlog: { filter: { valueHint: '{{ filter }}: {{ value }}' } },
    };
    await render(
      'backlog',
      {},
      { view: 'all', feature: '3', tag: 'ux', actor: '4', creators: '77' },
      [{ provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => of(translation) } }],
    );
    http.expectOne(`${base}/actors`).flush([{ id: 4, uid: 1, name: 'Buyer', storyCount: 1 }]);
    answerShared([story({ id: 7, featureId: 3, tags: ['ux'], actorIds: [4] })]);
    await fixture.whenStable();
    expect(query('kn-print-filtered')?.textContent?.trim()).toBe(
      'Filters: backlog.filter.feature: Login · backlog.filter.tag: ux · backlog.filter.actor: Buyer · print.filters.creators: C C',
    );
  });

  it('says when no story of the view matches the filters', async () => {
    await render('backlog', {}, { view: 'all', tag: 'none' });
    answerShared([story({ id: 7, tags: ['ux'] })]);
    await fixture.whenStable();
    expect(query('kn-print-empty')?.textContent).toContain('print.empty.filtered');
  });

  it('opens the browser print dialog', async () => {
    await render('sprint', { sprint: 'S3' });
    await answerSprint([story({ sprintId: 21 })], []);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    query('kn-print-button')!.click();
    expect(print).toHaveBeenCalled();
  });

  it('puts the chosen cards in the URL', async () => {
    await render('sprint', { sprint: 'S3' });
    await answerSprint([story({ sprintId: 21 })], []);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    query('kn-print-choice-tasks')!.click();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { cards: 'tasks' }, replaceUrl: true }),
    );
  });
});

describe('sortTasks', () => {
  it('orders by story rank, then by task rank, story-less tasks first', () => {
    const stories = new Map([
      [1, story({ id: 1, rank: 2 })],
      [2, story({ id: 2, rank: 1 })],
    ]);
    const sorted = sortTasks(
      [
        task({ id: 1, storyId: 1, rank: 1 }),
        task({ id: 2, storyId: 2, rank: 2 }),
        task({ id: 3, storyId: 2, rank: 1 }),
        task({ id: 4, storyId: null, rank: 1 }),
      ],
      stories,
    );
    expect(sorted.map((item) => item.id)).toEqual([4, 3, 2, 1]);
  });
});
