// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { EMPTY, of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { Portfolio } from '../../../model/portfolio';
import { ProjectSummary } from '../../../model/project';
import { portfolio } from '../testing';
import { PortfolioFormDialog } from './portfolio-form-dialog';

describe('PortfolioFormDialog', () => {
  let fixture: ComponentFixture<PortfolioFormDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    );
  const type = async (testId: string, value: string) => {
    const input = el(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async () => {
    el('kn-portfolio-form-submit-button')!.click();
    await fixture.whenStable();
  };
  const project = (id: number, owner: boolean): ProjectSummary =>
    ({
      id,
      pkey: `P${id}`,
      name: `Project ${id}`,
      archived: false,
      myRoles: owner ? ['PRODUCT_OWNER'] : ['TEAM_MEMBER'],
    }) as ProjectSummary;

  async function setUp(
    edited: Portfolio | null,
    listed: ProjectSummary[] = [project(1, true), project(2, false)],
  ): Promise<void> {
    completeWith.mockClear();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        PortfolioFormDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { PORTFOLIO_KEY_TAKEN: 'taken', PORTFOLIO_PROJECT_TAKEN: 'project taken' },
              portfolios: { form: { projectTaken: 'elsewhere' } },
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
        { provide: Auth, useValue: { me: signal({ admin: false }) } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            data: edited,
            $implicit: { complete: vi.fn() },
            closed$: EMPTY,
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioFormDialog);
    http.expectOne((r) => r.url === '/api/v1/projects').flush(listed);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('creates a portfolio with its key in capitals and tells the creator their role', async () => {
    await setUp(null);
    expect(el('kn-portfolio-form-owner-note')).toBeTruthy();
    await type('kn-portfolio-form-key-input', 'pf-1');
    await type('kn-portfolio-form-name-input', ' Hospitals ');
    await submit();

    const request = http.expectOne('/api/v1/portfolios');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      fkey: 'PF1',
      name: 'Hospitals',
      description: null,
      framework: 'DEFAULT',
      projectIds: [],
    });
    const saved = portfolio();
    request.flush(saved);
    expect(completeWith).toHaveBeenCalledWith(saved);
  });

  it('offers only the projects the user is the product owner of', async () => {
    await setUp(null);
    const picker = fixture.debugElement.query((d) => d.name === 'kn-project-picker');
    const projects = picker.componentInstance.projects() as ProjectSummary[];
    expect(projects.map((p) => p.id)).toEqual([1]);
  });

  it('flags the projects already in another portfolio, not those of the edited one', async () => {
    const inPortfolio = (id: number) => ({ ...project(id, true), inPortfolio: true });
    await setUp(portfolio({ projects: [{ id: 3, pkey: 'P3', name: 'Project 3' }] }), [
      project(1, true),
      inPortfolio(2),
      inPortfolio(3),
    ]);
    const picker = fixture.debugElement.query((d) => d.name === 'kn-project-picker');
    const unavailable = picker.componentInstance.unavailable() as (id: number) => string | null;
    expect([1, 2, 3].map(unavailable)).toEqual([null, 'elsewhere', null]);
  });

  it('shows a taken key on its field and keeps the dialog open', async () => {
    await setUp(null);
    await type('kn-portfolio-form-key-input', 'PF');
    await type('kn-portfolio-form-name-input', 'Hospitals');
    await submit();
    http
      .expectOne('/api/v1/portfolios')
      .flush({ code: 'PORTFOLIO_KEY_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-portfolio-form-key-error')?.textContent).toContain('taken');
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('edits a portfolio, keeping its projects', async () => {
    await setUp(portfolio({ projects: [{ id: 3, pkey: 'P3', name: 'Other' }] }));
    expect(el('kn-portfolio-form-owner-note')).toBeNull();
    await type('kn-portfolio-form-name-input', 'Clinics');
    await submit();

    const request = http.expectOne('/api/v1/portfolios/7');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ name: 'Clinics', projectIds: [3] });
    request.flush(portfolio({ name: 'Clinics' }));
  });

  it('shows a refused project under the picker, and another refusal in a notification', async () => {
    await setUp(null);
    await type('kn-portfolio-form-key-input', 'PF');
    await type('kn-portfolio-form-name-input', 'Hospitals');
    await submit();
    http
      .expectOne('/api/v1/portfolios')
      .flush({ code: 'PORTFOLIO_PROJECT_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-portfolio-form-projects-error')?.textContent).toContain('project taken');
    expect(notify).not.toHaveBeenCalled();

    await submit();
    http
      .expectOne('/api/v1/portfolios')
      .flush({ code: 'PORTFOLIO_CREATION_DISABLED' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
