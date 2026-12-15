// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { story } from '../../../core/backlog/testing';
import { SprintApi } from '../../../core/planning/sprint-api';
import { SprintAutoplanData, SprintAutoplanDialog } from './sprint-autoplan-dialog';

describe('SprintAutoplanDialog', () => {
  let fixture: ComponentFixture<SprintAutoplanDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const notify = vi.fn(() => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;

  async function setup(data: SprintAutoplanData): Promise<void> {
    completeWith.mockClear();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SprintAutoplanDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { planning: { autoPlan: { prefilled: '{{ velocity }} from {{ sprint }}.' } } },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { completeWith, $implicit: { complete: vi.fn() }, data },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SprintAutoplanDialog);
    await fixture.whenStable();
  }

  /** Plans sprint 3 of project 5, as the planning page does for a sprint. */
  const sprint = (velocity: number | null): SprintAutoplanData => ({
    velocity,
    velocitySprint: velocity === null ? null : 'Sprint 4',
    plan: (plannedVelocity) => TestBed.inject(SprintApi).autoPlan(5, 3, plannedVelocity),
  });

  afterEach(() => http.verify());

  it('auto plans the sprint with the suggested velocity', async () => {
    await setup(sprint(21));
    el('kn-sprint-autoplan-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/sprints/3/auto-plan');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ plannedVelocity: 21 });
    req.flush([story()]);
    expect(completeWith).toHaveBeenCalledWith([story()]);
  });

  it('names the sprint the pre-filled velocity comes from', async () => {
    await setup(sprint(21));
    expect(el('kn-sprint-autoplan-velocity-source').textContent).toContain('21 from Sprint 4.');
  });

  it('explains an empty velocity: no closed sprint yet', async () => {
    await setup(sprint(null));
    expect(el('kn-sprint-autoplan-velocity-source').textContent).toContain(
      'planning.autoPlan.noVelocity',
    );
  });

  it('requires a planned velocity', async () => {
    await setup(sprint(null));
    el('kn-sprint-autoplan-submit-button').click();
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/sprints/3/auto-plan');
    expect(el('kn-sprint-autoplan-velocity-error').textContent).toContain(
      'planning.autoPlan.invalid',
    );
  });

  it('reports a backend refusal with a notification and stays open', async () => {
    await setup(sprint(8));
    el('kn-sprint-autoplan-submit-button').click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/sprints/3/auto-plan')
      .flush({ code: 'INVALID_SPRINT_STATE' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalled();
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('tells what a release plan covers and names a release failure', async () => {
    await setup({
      ...sprint(8),
      hint: 'planning.releaseAutoPlan.hint',
      failed: 'planning.releaseAutoPlan.failed',
    });
    expect(el('kn-sprint-autoplan-hint').textContent).toContain('planning.releaseAutoPlan.hint');
    el('kn-sprint-autoplan-submit-button').click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/sprints/3/auto-plan')
      .flush({ code: 'INVALID_RELEASE_STATE' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith(expect.anything(), {
      appearance: 'negative',
      label: 'planning.releaseAutoPlan.failed',
    });
  });
});
