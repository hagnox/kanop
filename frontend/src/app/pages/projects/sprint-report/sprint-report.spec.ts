// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { SprintReport as SprintReportData, SprintReportDay } from '../../../model/report';
import { SprintReport } from './sprint-report';

const url = '/api/v1/projects/5/sprints/21/report';

function day(date: string, overrides: Partial<SprintReportDay> = {}): SprintReportDay {
  return {
    date,
    remaining: null,
    ideal: null,
    spent: null,
    tasks: null,
    doneTasks: null,
    stories: null,
    doneStories: null,
    points: null,
    donePoints: null,
    ...overrides,
  };
}

function report(overrides: Partial<SprintReportData> = {}): SprintReportData {
  return {
    sprintId: 21,
    state: 'IN_PROGRESS',
    startDate: '2026-01-01',
    endDate: '2026-01-03',
    baseline: 10,
    days: [
      day('2026-01-01', {
        remaining: 10,
        ideal: 10,
        tasks: 4,
        doneTasks: 0,
        points: 8,
        donePoints: 0,
      }),
      day('2026-01-02', {
        remaining: 7,
        ideal: 5,
        tasks: 5,
        doneTasks: 2,
        points: 8,
        donePoints: 3,
      }),
      day('2026-01-03', { ideal: 0 }),
    ],
    ...overrides,
  };
}

describe('SprintReport', () => {
  let fixture: ComponentFixture<SprintReport>;
  let http: HttpTestingController;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        SprintReport,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SprintReport);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('sprintId', 21);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function flush(body: SprintReportData): Promise<void> {
    http.expectOne(url).flush(body);
    await fixture.whenStable();
  }

  it('shows a skeleton then the remaining time with the ideal line', async () => {
    expect(query('kn-report-sprint-loading')).toBeTruthy();
    await flush(report());
    expect(query('kn-report-sprint-loading')).toBeNull();
    expect(query('kn-report-sprint-baseline')?.textContent).toContain('reports.baseline');
    expect(query('kn-report-sprint-remaining-series-remaining')?.getAttribute('data-points')).toBe(
      '2',
    );
    expect(query('kn-report-sprint-remaining-series-ideal')?.getAttribute('data-points')).toBe('3');
  });

  it('switches to the task and point burnups', async () => {
    await flush(report());
    query('kn-report-sprint-tab-tasks')?.click();
    await fixture.whenStable();
    expect(query('kn-report-sprint-baseline')).toBeNull();
    expect(query('kn-report-sprint-tasks-legend-total')?.textContent).toContain(
      'reports.series.total',
    );
    expect(query('kn-report-sprint-tasks-series-done')?.getAttribute('data-points')).toBe('2');
    expect(query('kn-report-sprint-remaining-chart')).toBeNull();
    query('kn-report-sprint-tab-points')?.click();
    await fixture.whenStable();
    query('kn-report-sprint-points-toggle')?.click();
    await fixture.whenStable();
    expect(query('kn-report-sprint-points-cell-1-done')?.textContent?.trim()).toBe('3');
  });

  it('draws no ideal line without a baseline', async () => {
    await flush(report({ baseline: 0 }));
    expect(query('kn-report-sprint-baseline')).toBeNull();
    expect(query('kn-report-sprint-remaining-series-ideal')).toBeNull();
    expect(query('kn-report-sprint-remaining-series-remaining')).toBeTruthy();
  });

  it('explains that a waiting sprint has no chart yet', async () => {
    await flush(report({ state: 'WAIT', baseline: null, days: [day('2026-01-01')] }));
    expect(query('kn-report-sprint-not-started')?.textContent).toContain(
      'reports.empty.notStarted',
    );
    expect(query('kn-report-sprint-tabs')).toBeNull();
  });

  it('says when nothing was recorded', async () => {
    await flush(report({ baseline: null, days: [day('2026-01-01'), day('2026-01-02')] }));
    expect(query('kn-report-sprint-no-data')?.textContent).toContain('reports.empty.noData');
    expect(query('kn-report-sprint-tabs')).toBeTruthy();
  });

  it('shows the error and retries', async () => {
    http
      .expectOne(url)
      .flush({ code: 'SPRINT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(query('kn-report-sprint-error')).toBeTruthy();
    query('kn-report-sprint-retry-button')?.click();
    await fixture.whenStable();
    expect(query('kn-report-sprint-loading')).toBeTruthy();
    await flush(report());
    expect(query('kn-report-sprint-error')).toBeNull();
  });

  it('shows the sprint name as subtitle', async () => {
    fixture.componentRef.setInput('name', 'Sprint 1 – Login');
    await flush(report());
    expect(query('kn-report-sprint-name')?.textContent).toContain('Sprint 1 – Login');
  });

  it('reloads silently when the refresh input changes', async () => {
    await flush(report());
    fixture.componentRef.setInput('refresh', {});
    await fixture.whenStable();
    expect(query('kn-report-sprint-loading')).toBeNull();
    await flush(report({ baseline: null }));
    expect(query('kn-report-sprint-baseline')).toBeNull();
  });
});
