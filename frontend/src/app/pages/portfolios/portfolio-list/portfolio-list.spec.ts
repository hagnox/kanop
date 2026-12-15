// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Portfolio } from '../../../model/portfolio';
import { portfolio } from '../testing';
import { PortfolioList } from './portfolio-list';

describe('PortfolioList', () => {
  let fixture: ComponentFixture<PortfolioList>;
  let http: HttpTestingController;
  const open = vi.fn(() => of(portfolio({ id: 9, name: 'New' })));
  const notify = vi.fn(() => of(undefined));

  const all = (testId: string) =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        `[data-testid^="${testId}"]`,
      ),
    );
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const flush = async (portfolios: Portfolio[] | null) => {
    const request = http.expectOne('/api/v1/portfolios');
    if (portfolios) {
      request.flush(portfolios);
    } else {
      request.flush(null, { status: 500, statusText: 'Error' });
    }
    await fixture.whenStable();
  };

  beforeEach(async () => {
    open.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        PortfolioList,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'portfolios/:portfolioId', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioList);
    await fixture.whenStable();
  });

  it('lists the portfolios by name with their role and link', async () => {
    await flush([
      portfolio({ id: 8, fkey: 'OPS', name: 'Operations', role: 'STAKEHOLDER' }),
      portfolio({ id: 7, fkey: 'PF', name: 'Hospitals', role: null }),
    ]);
    expect(all('kn-portfolios-card-role-').map((e) => e.textContent?.trim())).toEqual([
      'portfolios.roles.ADMIN',
      'portfolios.roles.STAKEHOLDER',
    ]);
    expect(el('kn-portfolios-card-PF')?.getAttribute('href')).toBe('/portfolios/7');
    expect(el('kn-portfolios-create-button')).toBeTruthy();
  });

  it('offers to create the first portfolio, then opens it', async () => {
    await flush([]);
    el('kn-portfolios-empty-create-button')!.click();
    await fixture.whenStable();
    expect(open).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/portfolios/9');
  });

  it('offers to retry when the list fails', async () => {
    await flush(null);
    el('kn-portfolios-retry-button')!.click();
    await flush([portfolio()]);
    expect(el('kn-portfolios-error')).toBeNull();
    expect(el('kn-portfolios-card-PF')).toBeTruthy();
  });
});
