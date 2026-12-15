// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { PortfolioProgress as Progress, PortfolioSprintPoints } from '../../../model/portfolio';
import { ReportChart } from '../../projects/report-chart/report-chart';
import { portfolio } from '../testing';
import { PortfolioProgress } from './portfolio-progress';

describe('PortfolioProgress', () => {
  let fixture: ComponentFixture<PortfolioProgress>;
  let http: HttpTestingController;

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const sprint = (startDate: string, donePoints: number): PortfolioSprintPoints => ({
    sprintId: 1,
    number: 1,
    releaseName: 'R1',
    state: 'DONE',
    startDate,
    endDate: startDate,
    donePoints,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PortfolioProgress,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { portfolios: { progress: { withoutSprints: 'Without sprints: {{projects}}.' } } },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioProgress);
    fixture.componentRef.setInput('portfolio', portfolio());
    fixture.detectChanges();
    TestBed.tick();
  });

  async function answer(progress: Progress): Promise<void> {
    http.expectOne('/api/v1/portfolios/7/progress').flush(progress);
    await fixture.whenStable();
  }

  it('draws a line per project on the start dates of all their sprints', async () => {
    await answer({
      projects: [
        {
          id: 2,
          pkey: 'ZB',
          name: 'Beta',
          sprints: [sprint('2026-11-02', 8), sprint('2026-11-16', 10)],
        },
        { id: 1, pkey: 'ZA', name: 'Alpha', sprints: [sprint('2026-11-09', 5)] },
        { id: 3, pkey: 'K', name: 'Kanban', sprints: [] },
      ],
    });
    const chart = fixture.debugElement.query(
      (node) => node.componentInstance instanceof ReportChart,
    ).componentInstance as ReportChart;
    expect(chart.categories()).toEqual(['Nov 2, 2026', 'Nov 9, 2026', 'Nov 16, 2026']);
    expect(chart.series()).toEqual([
      { id: 'ZA', label: 'Alpha', values: [null, 5, null] },
      { id: 'ZB', label: 'Beta', values: [8, null, 10] },
    ]);
    expect(el('kn-portfolio-progress-without')?.textContent).toContain(
      'Without sprints: Kanban (K).',
    );
  });

  it('says when no project has a sprint yet', async () => {
    await answer({ projects: [{ id: 3, pkey: 'K', name: 'Kanban', sprints: [] }] });
    expect(el('kn-portfolio-progress-empty')).toBeTruthy();
    expect(el('kn-portfolio-progress-chart')).toBeNull();
  });

  it('says when the progress cannot be loaded', async () => {
    http
      .expectOne('/api/v1/portfolios/7/progress')
      .flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el('kn-portfolio-progress-error')).toBeTruthy();
  });
});
