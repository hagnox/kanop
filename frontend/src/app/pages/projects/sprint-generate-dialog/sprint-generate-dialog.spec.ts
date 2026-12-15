// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { sprint } from '../../../core/backlog/testing';
import { SprintGenerateDialog } from './sprint-generate-dialog';

describe('SprintGenerateDialog', () => {
  let fixture: ComponentFixture<SprintGenerateDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const notify = vi.fn(() => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;

  beforeEach(async () => {
    completeWith.mockClear();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SprintGenerateDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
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
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { projectId: 5, releaseId: 1 },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SprintGenerateDialog);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const preferences = (sprintDurationDays: number) =>
    http.expectOne('/api/v1/projects/5/preferences').flush({ sprintDurationDays });

  it('generates sprints with the default duration of 14 days', async () => {
    http
      .expectOne('/api/v1/projects/5/preferences')
      .flush(null, { status: 500, statusText: 'Server Error' });
    el('kn-sprint-generate-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/releases/1/sprints/generate');
    expect(req.request.body).toEqual({ durationDays: 14 });
    req.flush([sprint()]);
    expect(completeWith).toHaveBeenCalledWith([sprint()]);
  });

  it('proposes the sprint length of the project', async () => {
    preferences(21);
    await fixture.whenStable();
    expect(el('kn-sprint-generate-duration-input').value).toBe('21');
    el('kn-sprint-generate-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/releases/1/sprints/generate');
    expect(req.request.body).toEqual({ durationDays: 21 });
    req.flush([]);
  });

  it('reports a backend refusal with a notification and stays open', async () => {
    preferences(14);
    el('kn-sprint-generate-submit-button').click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/releases/1/sprints/generate')
      .flush({ code: 'NO_ROOM_FOR_SPRINT' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalled();
    expect(completeWith).not.toHaveBeenCalled();
  });
});
