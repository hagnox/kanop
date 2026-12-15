// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { PortfolioAlignment as Alignment } from '../../../model/portfolio';
import { portfolio } from '../testing';
import { PortfolioAlignment } from './portfolio-alignment';

describe('PortfolioAlignment', () => {
  let fixture: ComponentFixture<PortfolioAlignment>;
  let http: HttpTestingController;

  const notice = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="kn-portfolio-alignment"]',
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PortfolioAlignment,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              portfolios: {
                alignment: {
                  label: 'Dates:',
                  aligned: 'Aligned until {{date}}.',
                  misaligned: 'Out of line: {{projects}}.',
                  notEnough: 'Nothing to compare.',
                  failed: 'Failed.',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioAlignment);
    fixture.componentRef.setInput('portfolio', portfolio());
    fixture.detectChanges();
    TestBed.tick();
  });

  async function answer(alignment: Alignment): Promise<void> {
    http.expectOne('/api/v1/portfolios/7/alignment').flush(alignment);
    await fixture.whenStable();
  }

  it('gives the date until which the projects are aligned', async () => {
    await answer({ status: 'ALIGNED', alignedUntil: '2026-12-31', misaligned: [] });
    expect(notice()?.dataset['status']).toBe('ALIGNED');
    expect(notice()?.getAttribute('data-appearance')).toBe('positive');
    expect(notice()?.textContent).toContain('Aligned until Dec 31, 2026.');
  });

  it('names the projects out of line', async () => {
    await answer({
      status: 'MISALIGNED',
      alignedUntil: null,
      misaligned: [
        { id: 2, pkey: 'P2', name: 'Two' },
        { id: 3, pkey: 'P3', name: 'Three' },
      ],
    });
    expect(notice()?.getAttribute('data-appearance')).toBe('warning');
    expect(notice()?.textContent).toContain('Out of line: Two (P2) and Three (P3).');
  });

  it('says when there are no dates to compare', async () => {
    await answer({ status: 'NOT_ENOUGH_DATES', alignedUntil: null, misaligned: [] });
    expect(notice()?.getAttribute('data-appearance')).toBe('info');
    expect(notice()?.textContent).toContain('Nothing to compare.');
  });

  it('says when the alignment cannot be loaded', async () => {
    http
      .expectOne('/api/v1/portfolios/7/alignment')
      .flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(notice()).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="kn-portfolio-alignment-error"]',
      )?.textContent,
    ).toContain('Failed.');
  });

  it('loads again when the portfolio changes', async () => {
    await answer({ status: 'NOT_ENOUGH_DATES', alignedUntil: null, misaligned: [] });
    fixture.componentRef.setInput('portfolio', portfolio({ name: 'Renamed' }));
    fixture.detectChanges();
    TestBed.tick();
    await answer({ status: 'ALIGNED', alignedUntil: '2026-12-31', misaligned: [] });
    expect(notice()?.dataset['status']).toBe('ALIGNED');
  });
});
