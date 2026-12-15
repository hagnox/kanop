// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDay, TuiDayRange } from '@taiga-ui/cdk';
import { provideTaiga } from '@taiga-ui/core';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { KanbanMetrics } from '../../../model/report';
import { ProjectReports } from './project-reports';

const url = '/api/v1/projects/5/kanban/metrics';

const project: Project = {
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
  myRoles: ['STAKEHOLDER'],
  owned: false,
  team: { id: 1, name: 'Team' },
  type: 'KANBAN',
};

const metrics: KanbanMetrics = {
  from: '2030-01-07',
  to: '2030-01-20',
  throughput: 2,
  cycleTimeMedian: 2,
  cycleTimeP85: 4.5,
  weeks: [
    { weekStart: '2030-01-07', throughput: 2, cycleTimeMedian: 2, cycleTimeP85: 4.5 },
    { weekStart: '2030-01-14', throughput: 0, cycleTimeMedian: null, cycleTimeP85: null },
  ],
  stories: [
    {
      storyId: 11,
      uid: 3,
      name: 'Login',
      inProgressAt: '2030-01-07T09:00:00Z',
      doneAt: '2030-01-09T09:00:00Z',
      cycleTime: 2,
    },
    {
      storyId: 12,
      uid: 4,
      name: 'Logout',
      inProgressAt: null,
      doneAt: '2030-01-11T21:00:00Z',
      cycleTime: null,
    },
  ],
};

describe('ProjectReports', () => {
  let fixture: ComponentFixture<ProjectReports>;
  let http: HttpTestingController;
  const query = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function start(path = '/'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        ProjectReports,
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
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set(project);
    await TestBed.inject(Router).navigateByUrl(path);
    fixture = TestBed.createComponent(ProjectReports);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('loads the default range, then shows the figures, the weekly throughput and the stories', async () => {
    await start();
    expect(query('kn-kanban-metrics-loading')).toBeTruthy();
    http.expectOne(url).flush(metrics);
    await fixture.whenStable();

    expect(query('kn-kanban-metrics-throughput')?.textContent).toContain(
      'kanbanMetrics.storiesOther',
    );
    expect(query('kn-kanban-metrics-median')?.textContent).toContain('kanbanMetrics.daysOther');
    expect(query('kn-kanban-metrics-throughput-bars')).toBeTruthy();
    expect(query('kn-kanban-metrics-throughput-legend-throughput')).toBeTruthy();
    expect(query('kn-kanban-metrics-story-3')?.textContent).toContain('KAN-3');
    expect(query('kn-kanban-metrics-story-link-3')?.getAttribute('href')).toBe(
      '/projects/KAN/backlog?story=11',
    );
    expect(query('kn-kanban-metrics-story-cycle-4')?.textContent).toContain(
      'kanbanMetrics.noCycleTime',
    );
    expect((query('kn-kanban-metrics-range-input') as HTMLInputElement).value).toContain('2030');
  });

  it('switches to the cycle time lines', async () => {
    await start();
    http.expectOne(url).flush(metrics);
    await fixture.whenStable();
    query('kn-kanban-metrics-tab-cycleTime')?.click();
    await fixture.whenStable();
    expect(query('kn-kanban-metrics-cycleTime-series-median')?.getAttribute('data-points')).toBe(
      '1',
    );
    expect(query('kn-kanban-metrics-cycleTime-series-p85')).toBeTruthy();
    expect(query('kn-kanban-metrics-throughput-bars')).toBeNull();
  });

  it('reads the range from the address and puts a new one there', async () => {
    await start('/?from=2030-01-07&to=2030-01-20');
    http.expectOne(`${url}?from=2030-01-07&to=2030-01-20`).flush(metrics);
    await fixture.whenStable();

    const component = fixture.componentInstance as unknown as {
      selectRange(range: TuiDayRange | null): void;
    };
    component.selectRange(null);
    component.selectRange(
      new TuiDayRange(TuiDay.jsonParse('2030-01-07'), TuiDay.jsonParse('2030-01-20')),
    );
    http.expectNone(() => true);
    component.selectRange(
      new TuiDayRange(TuiDay.jsonParse('2029-12-01'), TuiDay.jsonParse('2030-01-20')),
    );
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/?from=2029-12-01&to=2030-01-20');
    http.expectOne(`${url}?from=2029-12-01&to=2030-01-20`).flush(metrics);
  });

  it('says when nothing was finished in the range', async () => {
    await start();
    http
      .expectOne(url)
      .flush({ ...metrics, throughput: 0, cycleTimeMedian: null, cycleTimeP85: null, stories: [] });
    await fixture.whenStable();
    expect(query('kn-kanban-metrics-empty')?.textContent).toContain('kanbanMetrics.empty');
    expect(query('kn-kanban-metrics-median')?.textContent).toContain('—');
    expect(query('kn-kanban-metrics-tabs')).toBeNull();
  });

  it('shows the error with the backend code and retries', async () => {
    await start();
    http
      .expectOne(url)
      .flush({ code: 'PROJECT_TYPE_MISMATCH' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(query('kn-kanban-metrics-error')?.textContent).toContain('reports.loadError');
    query('kn-kanban-metrics-retry-button')?.click();
    http.expectOne(url).flush(metrics);
    await fixture.whenStable();
    expect(query('kn-kanban-metrics-error')).toBeNull();
  });
});
