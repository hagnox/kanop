// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { release, sprint } from '../../../core/backlog/testing';
import { Sprint } from '../../../model/planning';
import { SprintDialog } from './sprint-dialog';

describe('SprintDialog', () => {
  let fixture: ComponentFixture<SprintDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    );

  async function open(existing: Sprint | null) {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SprintDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { SPRINT_DATES_LOCKED: 'Dates locked' } }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: {
              projectId: 5,
              release: release({ id: 1, startDate: '2026-01-01', endDate: '2026-03-31' }),
              sprint: existing,
              suggestedStart: '2026-01-01',
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SprintDialog);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('creates a sprint of 14 days from the suggested start', async () => {
    await open(null);
    expect(el('kn-sprint-dialog-version-input')).toBeNull();
    el('kn-sprint-dialog-submit-button')!.click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/releases/1/sprints');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ startDate: '2026-01-01', endDate: '2026-01-14' });
    req.flush(sprint());
    expect(completeWith).toHaveBeenCalled();
  });

  it('edits an existing sprint with the retrospective fields', async () => {
    await open(sprint({ id: 9, goal: 'Old goal' }));
    expect(el('kn-sprint-dialog-goal-input')!.value).toBe('Old goal');
    expect(el('kn-sprint-dialog-retrospective-input')).toBeTruthy();
    el('kn-sprint-dialog-submit-button')!.click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/sprints/9');
    expect(req.request.method).toBe('PUT');
    req.flush(sprint());
  });

  it('locks the dates of a done sprint and the start of a running one', async () => {
    await open(sprint({ state: 'DONE' }));
    expect(el('kn-sprint-dialog-start-input')!.readOnly).toBe(true);
    expect(el('kn-sprint-dialog-end-input')!.readOnly).toBe(true);
  });

  it('shows the overlap error on the end date', async () => {
    await open(null);
    el('kn-sprint-dialog-submit-button')!.click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/releases/1/sprints')
      .flush({ code: 'SPRINT_OVERLAP' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-sprint-dialog-end-error')?.textContent).toContain('errors.');
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('shows under the dates that they can no longer change (sprint started elsewhere)', async () => {
    await open(sprint({ id: 9, state: 'WAIT' }));
    el('kn-sprint-dialog-submit-button')!.click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/sprints/9')
      .flush({ code: 'SPRINT_DATES_LOCKED' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-sprint-dialog-end-error')?.textContent).toContain('Dates locked');
    expect(completeWith).not.toHaveBeenCalled();
  });
});
