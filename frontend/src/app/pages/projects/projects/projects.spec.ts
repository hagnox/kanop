// SPDX-License-Identifier: AGPL-3.0-only
import { vi } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ProjectSummary } from '../../../model/project';
import { Projects } from './projects';

const mine: ProjectSummary[] = [
  {
    id: 1,
    pkey: 'KAN',
    name: 'Kanop',
    privateProject: true,
    archived: false,
    myRoles: ['PRODUCT_OWNER', 'SCRUM_MASTER'],
    team: { id: 1, name: 'Team' },
  },
  {
    id: 2,
    pkey: 'OLD',
    name: 'Legacy',
    privateProject: false,
    archived: true,
    myRoles: [],
    team: { id: 2, name: 'Old' },
  },
];

describe('Projects', () => {
  let fixture: ComponentFixture<Projects>;
  let http: HttpTestingController;
  const open = vi.fn(() => of({ id: 9, pkey: 'NEW' }));

  const all = (testId: string) =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        `[data-testid="${testId}"]`,
      ),
    );
  const el = (testId: string) => all(testId)[0] ?? null;
  const flushList = (scope: string, body: ProjectSummary[]) => {
    http
      .expectOne((r) => r.url === '/api/v1/projects' && r.params.get('scope') === scope)
      .flush(body);
  };

  beforeEach(async () => {
    open.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        Projects,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'projects/:id', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Projects);
    await fixture.whenStable();
  });

  it('loads my projects and renders cards with badges and roles', async () => {
    flushList('mine', mine);
    await fixture.whenStable();
    expect(all('kn-projects-card-pkey').map((e) => e.textContent?.trim())).toEqual(['KAN', 'OLD']);
    expect(all('kn-projects-card-private-badge')).toHaveLength(1);
    expect(all('kn-projects-card-archived-badge')).toHaveLength(1);
    expect(all('kn-projects-card-role-badge')).toHaveLength(2);
    expect(el('kn-projects-card-KAN')?.getAttribute('href')).toBe('/projects/KAN');
  });

  it('shows the project type on every card, Scrum when the type is missing', async () => {
    flushList('mine', [{ ...mine[0], type: 'KANBAN' }, mine[1]]);
    await fixture.whenStable();
    expect(all('kn-projects-card-type-badge').map((e) => e.textContent?.trim())).toEqual([
      'projects.type.KANBAN',
      'projects.type.SCRUM',
    ]);
  });

  it('dims archived projects and lists them last', async () => {
    flushList('mine', [mine[1], mine[0]]);
    await fixture.whenStable();
    expect(all('kn-projects-card-pkey').map((e) => e.textContent?.trim())).toEqual(['KAN', 'OLD']);
    expect(el('kn-projects-card-OLD')?.classList.contains('archived')).toBe(true);
    expect(el('kn-projects-card-KAN')?.classList.contains('archived')).toBe(false);
  });

  it('shows the empty state', async () => {
    flushList('mine', []);
    await fixture.whenStable();
    expect(el('kn-projects-empty')).toBeTruthy();
    expect(el('kn-projects-list')).toBeNull();
    expect(el('kn-projects-empty-create-button')).toBeTruthy();
  });

  it('shows an error state with a retry action', async () => {
    http
      .expectOne((r) => r.url === '/api/v1/projects')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el('kn-projects-error')).toBeTruthy();
    el('kn-projects-retry-button')!.click();
    flushList('mine', mine);
    await fixture.whenStable();
    expect(el('kn-projects-error')).toBeNull();
  });

  it('shows a skeleton while loading', () => {
    expect(el('kn-projects-loading')).toBeTruthy();
    flushList('mine', []);
  });

  it('loads public projects when the second tab is selected', async () => {
    flushList('mine', mine);
    await fixture.whenStable();
    el('kn-projects-public-tab')!.click();
    await fixture.whenStable();
    flushList('public', [mine[1]]);
    await fixture.whenStable();
    expect(all('kn-projects-card-pkey')).toHaveLength(1);
  });

  it('opens the create dialog', async () => {
    flushList('mine', []);
    await fixture.whenStable();
    el('kn-projects-create-button')!.click();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('creates the sample project from the empty state and opens it', async () => {
    flushList('mine', []);
    await fixture.whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el('kn-projects-empty-sample-button')!.click();
    await fixture.whenStable();
    expect(el('kn-projects-create-button')!.hasAttribute('disabled')).toBe(true);
    expect(el('kn-projects-empty-create-button')!.hasAttribute('disabled')).toBe(true);
    const req = http.expectOne('/api/v1/projects/sample');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 9, pkey: 'PETALICE' });
    expect(navigate).toHaveBeenCalledWith(['/projects', 'PETALICE']);
  });
});
