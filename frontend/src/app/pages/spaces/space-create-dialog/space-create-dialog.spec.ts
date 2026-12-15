// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { EMPTY, of } from 'rxjs';
import { docSpace } from '../testing';
import { SpaceCreateDialog } from './space-create-dialog';

describe('SpaceCreateDialog', () => {
  let fixture: ComponentFixture<SpaceCreateDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;
  const type = async (testId: string, value: string) => {
    const input = el(testId);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async () => {
    el('kn-space-create-submit-button').click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    completeWith.mockClear();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SpaceCreateDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { DOC_SPACE_KEY_TAKEN: 'taken', UNKNOWN: 'unknown' },
              validation: { required: 'required', projectKey: 'bad key' },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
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
            closed$: EMPTY,
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SpaceCreateDialog);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('creates the space with an uppercase key and a trimmed name', async () => {
    await type('kn-space-create-key-input', 'h b!é');
    expect(el('kn-space-create-key-input').value).toBe('HB');
    await type('kn-space-create-name-input', '  Handbook ');
    await submit();
    const request = http.expectOne('/api/v1/doc-spaces');
    expect(request.request.body).toEqual({ key: 'HB', name: 'Handbook' });
    request.flush(docSpace());
    expect(completeWith).toHaveBeenCalledWith(docSpace());
  });

  it('checks the fields before sending', async () => {
    await submit();
    expect(el('kn-space-create-key-error').textContent).toContain('required');
    expect(el('kn-space-create-name-error').textContent).toContain('required');
    await type('kn-space-create-key-input', '123');
    expect(el('kn-space-create-key-error').textContent).toContain('bad key');
  });

  it('shows a taken key under the key field until it changes', async () => {
    await type('kn-space-create-key-input', 'KAN');
    await type('kn-space-create-name-input', 'Docs');
    await submit();
    http
      .expectOne('/api/v1/doc-spaces')
      .flush({ code: 'DOC_SPACE_KEY_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-space-create-key-error').textContent).toContain('taken');
    expect(completeWith).not.toHaveBeenCalled();
    await type('kn-space-create-key-input', 'KAN2');
    expect(el('kn-space-create-key-error').textContent).not.toContain('taken');
  });

  it('reports other failures in a notification', async () => {
    await type('kn-space-create-key-input', 'HB');
    await type('kn-space-create-name-input', 'Handbook');
    await submit();
    http.expectOne('/api/v1/doc-spaces').flush(null, { status: 500, statusText: 'Error' });
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
