// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import {
  ParkingLot,
  ReleaseReport as ReleaseReportData,
  ReleaseReportSprint,
} from '../../../model/report';
import { flowPoint } from '../../../core/reports/testing';
import { ReleaseReport } from './release-report';

const url = '/api/v1/projects/5/releases/2/report';
const parkingLotUrl = '/api/v1/projects/5/releases/2/parking-lot';
const flowUrl = '/api/v1/projects/5/releases/2/cumulative-flow';
const parkingLot: ParkingLot = {
  releaseId: 2,
  features: [
    {
      featureId: 7,
      uid: 3,
      name: 'Payments',
      color: '#ff7043',
      stories: 3,
      doneStories: 1,
      percent: 33.3,
    },
    {
      featureId: 8,
      uid: 4,
      name: 'Search',
      color: '#0067e8',
      stories: 2,
      doneStories: 2,
      percent: 100,
    },
  ],
};

function sprint(overrides: Partial<ReleaseReportSprint>): ReleaseReportSprint {
  return {
    sprintId: 21,
    orderNumber: 1,
    number: 1,
    goal: null,
    state: 'WAIT',
    startDate: '2026-01-01',
    endDate: '2026-01-14',
    capacity: null,
    velocity: null,
    scopePoints: null,
    donePointsCumulative: null,
    ...overrides,
  };
}

const data: ReleaseReportData = {
  releaseId: 2,
  state: 'IN_PROGRESS',
  sprints: [
    sprint({
      sprintId: 21,
      orderNumber: 1,
      number: 4,
      state: 'DONE',
      capacity: 10,
      velocity: 8,
      scopePoints: 40,
      donePointsCumulative: 8,
    }),
    sprint({
      sprintId: 22,
      orderNumber: 2,
      number: 5,
      state: 'IN_PROGRESS',
      capacity: 12,
      velocity: 3,
      scopePoints: 42,
      donePointsCumulative: 11,
    }),
    sprint({ sprintId: 23, orderNumber: 3, number: 6 }),
  ],
};

describe('ReleaseReport', () => {
  let fixture: ComponentFixture<ReleaseReport>;
  let http: HttpTestingController;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ReleaseReport,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReleaseReport);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('releaseId', 2);
    fixture.componentRef.setInput('name', 'Release with a long name');
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function flush(body: ReleaseReportData, lot: ParkingLot = parkingLot): Promise<void> {
    http.expectOne(url).flush(body);
    http.expectOne(parkingLotUrl).flush(lot);
    http.expectOne(flowUrl).flush({ releaseId: 2, points: [flowPoint({ kind: 'START' })] });
    await fixture.whenStable();
  }

  it('draws the burnup of scope against cumulative done points', async () => {
    expect(query('kn-report-release-loading')).toBeTruthy();
    expect(query('kn-report-release-name')?.textContent).toContain('Release with a long name');
    await flush(data);
    expect(query('kn-report-release-burnup-series-scope')?.getAttribute('data-points')).toBe('2');
    expect(query('kn-report-release-burnup-series-done')?.getAttribute('data-points')).toBe('2');
    query('kn-report-release-burnup-toggle')?.click();
    await fixture.whenStable();
    expect(query('kn-report-release-burnup-row-1')?.textContent).toContain('reports.inProgress');
    expect(query('kn-report-release-burnup-row-0')?.textContent).not.toContain(
      'reports.inProgress',
    );
    expect(query('kn-report-release-burnup-cell-1-done')?.textContent?.trim()).toBe('11');
    expect(query('kn-report-release-burnup-cell-2-scope')?.textContent?.trim()).toBe('—');
  });

  it('shows velocity against capacity as bars', async () => {
    await flush(data);
    query('kn-report-release-tab-velocity')?.click();
    await fixture.whenStable();
    expect(query('kn-report-release-velocity-bars')).toBeTruthy();
    expect(query('kn-report-release-velocity-legend-capacity')).toBeTruthy();
    query('kn-report-release-velocity-toggle')?.click();
    await fixture.whenStable();
    expect(query('kn-report-release-velocity-cell-0-velocity')?.textContent?.trim()).toBe('8');
    expect(query('kn-report-release-velocity-cell-1-capacity')?.textContent?.trim()).toBe('12');
    expect(query('kn-report-release-velocity-cell-1-velocity')?.textContent?.trim()).toBe('—');
    expect(query('kn-report-release-velocity-cell-1-current')?.textContent?.trim()).toBe('3');
    expect(query('kn-report-release-velocity-legend-current')?.textContent).toContain(
      'reports.inProgress',
    );
  });

  it('shows the share of done stories of each feature in its colour', async () => {
    await flush(data);
    query('kn-report-release-tab-parkingLot')?.click();
    await fixture.whenStable();
    const bar = query('kn-report-release-parking-lot-bar-0') as HTMLProgressElement;
    expect(bar.value).toBe(33.3);
    expect(query('kn-report-release-parking-lot-feature-0')?.textContent).toContain('Payments');
    expect((query('kn-report-release-parking-lot-bar-1') as HTMLProgressElement).value).toBe(100);
    expect(query('kn-report-release-burnup-chart')).toBeNull();
  });

  it('explains that no feature story is planned in the release', async () => {
    await flush(data, { releaseId: 2, features: [] });
    query('kn-report-release-tab-parkingLot')?.click();
    await fixture.whenStable();
    expect(query('kn-report-release-parking-lot-empty')?.textContent).toContain(
      'reports.parkingLot.emptyRelease',
    );
  });

  it('explains that no sprint has started', async () => {
    await flush({ releaseId: 2, state: 'WAIT', sprints: [sprint({})] });
    expect(query('kn-report-release-no-sprints')?.textContent).toContain('reports.empty.noSprints');
    expect(query('kn-report-release-tabs')).toBeNull();
  });

  it('tells which tab is chosen and keeps every tab in the same panel', async () => {
    await flush(data);
    expect(query('kn-report-release-tab-burnup')?.getAttribute('aria-pressed')).toBe('true');
    expect(query('kn-report-release-tab-parkingLot')?.getAttribute('aria-pressed')).toBe('false');
    query('kn-report-release-tab-parkingLot')?.click();
    await fixture.whenStable();
    expect(query('kn-report-release-tab-burnup')?.getAttribute('aria-pressed')).toBe('false');
    expect(query('kn-report-release-tab-parkingLot')?.getAttribute('aria-pressed')).toBe('true');
    expect(query('kn-report-release-panel')?.contains(query('kn-report-release-parking-lot'))).toBe(
      true,
    );
  });

  it('shows the cumulative flow of the release', async () => {
    await flush(data);
    query('kn-report-release-tab-cumulativeFlow')?.click();
    await fixture.whenStable();
    expect(query('kn-report-release-cumulative-flow-bars')).toBeTruthy();
  });

  it('shows the error and retries', async () => {
    http
      .expectOne(url)
      .flush({ code: 'RELEASE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    http.match(parkingLotUrl);
    http.match(flowUrl);
    await fixture.whenStable();
    expect(query('kn-report-release-error')).toBeTruthy();
    query('kn-report-release-retry-button')?.click();
    await fixture.whenStable();
    await flush(data);
    expect(query('kn-report-release-error')).toBeNull();
  });
});
