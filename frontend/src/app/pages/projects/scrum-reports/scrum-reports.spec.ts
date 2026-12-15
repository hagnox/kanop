// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ProjectContext } from '../../../core/project/project-context';
import { flowPoint } from '../../../core/reports/testing';
import { ParkingLot, ProjectVelocity, ProjectVelocitySprint } from '../../../model/report';
import { ScrumReports } from './scrum-reports';

const velocityUrl = '/api/v1/projects/5/velocity';
const parkingLotUrl = '/api/v1/projects/5/parking-lot';
const flowUrl = '/api/v1/projects/5/cumulative-flow';

function sprint(overrides: Partial<ProjectVelocitySprint>): ProjectVelocitySprint {
  return {
    sprintId: 21,
    number: 1,
    releaseId: 2,
    releaseName: '1.0',
    goal: null,
    startDate: '2026-01-01',
    endDate: '2026-01-14',
    capacity: 10,
    velocity: 8,
    ...overrides,
  };
}

const lot: ParkingLot = {
  releaseId: null,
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
  ],
};

describe('ScrumReports', () => {
  let fixture: ComponentFixture<ScrumReports>;
  let http: HttpTestingController;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ScrumReports,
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
        { provide: ProjectContext, useValue: { project: signal({ id: 5, pkey: 'KAN' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScrumReports);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function flush(velocity: ProjectVelocity, parkingLot: ParkingLot = lot): Promise<void> {
    http.expectOne(velocityUrl).flush(velocity);
    http.expectOne(parkingLotUrl).flush(parkingLot);
    http.expectOne(flowUrl).flush({ releaseId: null, points: [flowPoint({ kind: 'START' })] });
    await fixture.whenStable();
  }

  it('shows capacity and velocity of the closed sprints as bars', async () => {
    expect(query('kn-scrum-reports-loading')).toBeTruthy();
    await flush({
      sprints: [sprint({}), sprint({ sprintId: 22, number: 2, capacity: 12, velocity: 11 })],
    });
    expect(query('kn-scrum-reports-velocity-bars')).toBeTruthy();
    query('kn-scrum-reports-velocity-toggle')?.click();
    await fixture.whenStable();
    expect(query('kn-scrum-reports-velocity-cell-1-velocity')?.textContent?.trim()).toBe('11');
    expect(query('kn-scrum-reports-velocity-cell-0-capacity')?.textContent?.trim()).toBe('10');
  });

  it('names the release of each sprint when the sprints span several releases', async () => {
    await flush({
      sprints: [sprint({}), sprint({ sprintId: 30, number: 3, releaseId: 4, releaseName: '2.0' })],
    });
    query('kn-scrum-reports-velocity-toggle')?.click();
    await fixture.whenStable();
    expect(query('kn-scrum-reports-velocity-row-1')?.textContent).toContain('2.0');
  });

  it('explains that the velocity starts with the first closed sprint', async () => {
    await flush({ sprints: [] });
    expect(query('kn-scrum-reports-no-closed-sprints')?.textContent).toContain(
      'reports.empty.noClosedSprints',
    );
  });

  it('shows the project parking lot', async () => {
    await flush({ sprints: [] });
    query('kn-scrum-reports-tab-parkingLot')?.click();
    await fixture.whenStable();
    expect(query('kn-scrum-reports-parking-lot-feature-0')?.textContent).toContain('Payments');
  });

  it('puts its tabs in the page toolbar and tells which one is chosen', async () => {
    await flush({ sprints: [] });
    expect(query('kn-scrum-reports-bar')?.contains(query('kn-scrum-reports-tabs'))).toBe(true);
    expect(query('kn-scrum-reports-tab-velocity')?.getAttribute('aria-pressed')).toBe('true');
    query('kn-scrum-reports-tab-cumulativeFlow')?.click();
    await fixture.whenStable();
    expect(query('kn-scrum-reports-tab-velocity')?.getAttribute('aria-pressed')).toBe('false');
    expect(query('kn-scrum-reports-tab-cumulativeFlow')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the cumulative flow of the project', async () => {
    await flush({ sprints: [] });
    query('kn-scrum-reports-tab-cumulativeFlow')?.click();
    await fixture.whenStable();
    expect(query('kn-scrum-reports-cumulative-flow-bars')).toBeTruthy();
  });

  it('shows the error and retries', async () => {
    http
      .expectOne(velocityUrl)
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    http.match(parkingLotUrl);
    http.match(flowUrl);
    await fixture.whenStable();
    expect(query('kn-scrum-reports-error')).toBeTruthy();
    query('kn-scrum-reports-retry-button')?.click();
    await fixture.whenStable();
    await flush({ sprints: [] });
    expect(query('kn-scrum-reports-error')).toBeNull();
  });
});
