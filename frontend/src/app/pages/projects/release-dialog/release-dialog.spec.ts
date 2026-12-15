// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { release } from '../../../core/backlog/testing';
import { Release } from '../../../model/planning';
import { ReleaseDialog } from './release-dialog';

describe('ReleaseDialog', () => {
  let fixture: ComponentFixture<ReleaseDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    );

  async function open(existing: Release | null, suggestedStart: string | null = '2026-01-01') {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        ReleaseDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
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
            data: { projectId: 5, release: existing, suggestedStart },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReleaseDialog);
    await fixture.whenStable();
  }

  const fill = async (testId: string, value: string) => {
    const input = el(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('requires a name before calling the API', async () => {
    await open(null);
    el('kn-release-dialog-submit-button')!.click();
    await fixture.whenStable();
    expect(el('kn-release-dialog-name-error')?.textContent).toContain('validation.required');
  });

  it('creates a release with the suggested dates as ISO strings', async () => {
    await open(null);
    await fill('kn-release-dialog-name-input', 'R1');
    el('kn-release-dialog-submit-button')!.click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/releases');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      name: 'R1',
      startDate: '2026-01-01',
      endDate: '2026-03-31',
    });
    req.flush(release());
    expect(completeWith).toHaveBeenCalled();
  });

  it('updates an existing release', async () => {
    await open(release({ id: 2, name: 'Old' }));
    expect(el('kn-release-dialog-name-input')!.value).toBe('Old');
    el('kn-release-dialog-submit-button')!.click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/releases/2');
    expect(req.request.method).toBe('PUT');
    req.flush(release());
  });

  it('shows the name-taken error on the field', async () => {
    await open(null);
    await fill('kn-release-dialog-name-input', 'R1');
    el('kn-release-dialog-submit-button')!.click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/releases')
      .flush({ code: 'RELEASE_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-release-dialog-name-error')?.textContent).toContain('RELEASE_NAME_TAKEN');
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('shows an overlap error on the end date', async () => {
    await open(null);
    await fill('kn-release-dialog-name-input', 'R1');
    el('kn-release-dialog-submit-button')!.click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/releases')
      .flush({ code: 'RELEASE_OVERLAP' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-release-dialog-end-error')?.textContent).toContain('errors.');
  });
});
