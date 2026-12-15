// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { feature, release } from '../../../core/backlog/testing';
import { DiscardGuard } from '../../../core/discard-guard';
import { Feature } from '../../../model/backlog';
import { COLOR_PALETTE } from '../../../core/color/color-palette';
import { FeatureDialog } from './feature-dialog';

describe('FeatureDialog', () => {
  let fixture: ComponentFixture<FeatureDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;

  async function open(others: Feature[] = [], options: Record<string, unknown> = {}) {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        FeatureDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { projectId: 5 },
            ...options,
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FeatureDialog);
    http.expectOne({ method: 'GET', url: '/api/v1/projects/5/features' }).flush(others);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/releases').flush([release({ id: 8, name: 'R1' })]);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('asks before closing once the form is dirty', async () => {
    const confirm = vi.fn(() => of(false));
    const guard = new DiscardGuard(
      { open: confirm } as unknown as TuiDialogService,
      { translate: (key: string) => key } as unknown as TranslocoService,
    );
    await open([], { closable: guard, dismissible: guard });
    const closes: boolean[] = [];
    guard.subscribe((value) => closes.push(value));
    expect(closes).toEqual([true]);

    const input = el('kn-feature-dialog-name-input');
    input.value = 'Draft';
    input.dispatchEvent(new Event('input'));
    guard.subscribe((value) => closes.push(value));
    expect(closes).toEqual([true]);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('creates a feature with the default color', async () => {
    await open();
    const input = el('kn-feature-dialog-name-input');
    input.value = 'Auth';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el('kn-feature-dialog-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne({ method: 'POST', url: '/api/v1/projects/5/features' });
    expect(req.request.body.name).toBe('Auth');
    expect(req.request.body.releaseId).toBeNull();
    expect(req.request.body.color).toMatch(/^#[0-9a-f]{6}$/i);
    req.flush(feature());
    expect(completeWith).toHaveBeenCalled();
  });

  it('picks the first palette color not used by another feature', async () => {
    await open([feature({ id: 1, color: '#3B82F6' }), feature({ id: 2, color: '#14b8a6' })]);
    const swatches = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-testid="kn-feature-dialog-color-palette"] input[type="radio"]',
    );
    expect(swatches.length).toBe(COLOR_PALETTE.length);
    expect(el('kn-feature-dialog-color-swatch-green').checked).toBe(true);
  });

  it('labels the create button and shows no error state before submit', async () => {
    await open();
    expect(el('kn-feature-dialog-submit-button').textContent?.trim()).toBe(
      'backlog.features.submit',
    );
    const name = el('kn-feature-dialog-name-input');
    name.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(name.closest('tui-textfield')?.getAttribute('data-mode')).toBe('valid');
    expect(
      el('kn-feature-dialog-type-select').closest('tui-textfield')?.querySelector('[tuiButtonX]'),
    ).toBeNull();
    el('kn-feature-dialog-submit-button').click();
    await fixture.whenStable();
    expect(name.closest('tui-textfield')?.getAttribute('data-mode')).toBe('invalid');
  });
});
