// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { TranslatedTitleStrategy } from '../../../core/title/translated-title-strategy';
import { Portfolio } from '../../../model/portfolio';
import { portfolio } from '../testing';
import { PortfolioPage } from './portfolio-page';

describe('PortfolioPage', () => {
  let fixture: ComponentFixture<PortfolioPage>;
  let http: HttpTestingController;
  const open = vi.fn((..._args: unknown[]) => of<unknown>(true));
  const notify = vi.fn(() => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function show(
    answer: Portfolio | { status: number; code: string },
    admin = false,
  ): Promise<void> {
    open.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        PortfolioPage,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'portfolios', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ portfolioId: '7' })) },
        },
        { provide: Auth, useValue: { me: signal({ admin }) } },
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioPage);
    const request = http.expectOne('/api/v1/portfolios/7');
    if ('status' in answer) {
      request.flush({ code: answer.code }, { status: answer.status, statusText: 'Error' });
    } else {
      request.flush(answer);
    }
    // Project cards, the alignment and the progress load on their own: answer them before
    // waiting for the page to settle.
    fixture.detectChanges();
    TestBed.tick();
    http.match(() => true).forEach((pending) => pending.flush(answerOf(pending.request.url)));
    await fixture.whenStable();
  }

  function answerOf(url: string): object {
    if (url.endsWith('/alignment')) {
      return { status: 'ALIGNED', alignedUntil: '2026-12-31', misaligned: [] };
    }
    return url.endsWith('/progress') ? { projects: [] } : [];
  }

  it('shows a card per project and lets a business owner edit and delete', async () => {
    await show(
      portfolio({
        projects: [
          { id: 1, pkey: 'P1', name: 'One' },
          { id: 2, pkey: 'P2', name: 'Two' },
        ],
      }),
    );
    expect(el('kn-portfolio-project-P1')).toBeTruthy();
    expect(el('kn-portfolio-project-P2')).toBeTruthy();
    expect(el('kn-portfolio-edit-button')).toBeTruthy();
    expect(el('kn-portfolio-read-only')).toBeNull();
    expect(el('kn-portfolio-alignment')).toBeTruthy();
    expect(el('kn-portfolio-progress-empty')).toBeTruthy();
  });

  it('shows the progress of a single project without comparing its dates', async () => {
    await show(portfolio({ projects: [{ id: 1, pkey: 'P1', name: 'One' }] }));
    http.expectNone('/api/v1/portfolios/7/alignment');
    expect(el('kn-portfolio-alignment')).toBeNull();
    expect(el('kn-portfolio-progress-empty')).toBeTruthy();
  });

  it('shows a stakeholder the page without actions', async () => {
    await show(portfolio({ role: 'STAKEHOLDER' }));
    expect(el('kn-portfolio-edit-button')).toBeNull();
    expect(el('kn-portfolio-delete-button')).toBeNull();
    expect(el('kn-portfolio-read-only')).toBeTruthy();
    expect(el('kn-portfolio-add-projects-button')).toBeNull();
  });

  it('lets an administrator edit, member or not', async () => {
    await show(portfolio({ role: 'STAKEHOLDER' }), true);
    expect(el('kn-portfolio-edit-button')).toBeTruthy();
  });

  it('deletes the portfolio after a confirmation, then goes back to the list', async () => {
    await show(portfolio());
    el('kn-portfolio-delete-button')!.click();
    await fixture.whenStable();
    http.expectOne('/api/v1/portfolios/7').flush(null);
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/portfolios');
  });

  it('names the portfolio by its key in the tab title, and keeps the line breaks of its description', async () => {
    await show(portfolio({ description: 'First line\nSecond line' }));
    const title = TestBed.inject(TranslatedTitleStrategy);
    expect(title.detail()).toBe(portfolio().fkey);
    const subtitle = el('kn-portfolio-title-subtitle')!;
    expect(subtitle.textContent).toContain('First line\nSecond line');
    expect(getComputedStyle(subtitle).whiteSpace).toBe('pre-line');
    fixture.destroy();
    expect(title.detail()).toBeNull();
  });

  it('says when the portfolio does not exist', async () => {
    await show({ status: 404, code: 'PORTFOLIO_NOT_FOUND' });
    expect(el('kn-portfolio-error')?.textContent).toContain('portfolios.page.notFound');
  });
});
