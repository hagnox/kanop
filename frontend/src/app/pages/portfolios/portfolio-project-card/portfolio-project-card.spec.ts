// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Release, Sprint } from '../../../model/planning';
import { PortfolioProjectCard } from './portfolio-project-card';

describe('PortfolioProjectCard', () => {
  let fixture: ComponentFixture<PortfolioProjectCard>;
  let http: HttpTestingController;

  const text = (testId: string) =>
    (fixture.nativeElement as HTMLElement)
      .querySelector(`[data-testid="${testId}"]`)
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
  const release = (patch: Partial<Release>) => ({ id: 1, name: 'R1', state: 'WAIT', ...patch });
  const sprint = (patch: Partial<Sprint>) => ({
    id: 1,
    releaseId: 1,
    ref: 'S1',
    state: 'WAIT',
    storyCount: 0,
    doneStoryCount: 0,
    ...patch,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PortfolioProjectCard,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioProjectCard);
    fixture.componentRef.setInput('project', { id: 4, pkey: 'P4', name: 'Four' });
    // The plan requests stay pending until a test answers them: whenStable would wait for them.
    fixture.detectChanges();
    TestBed.tick();
  });

  it('shows the release and the sprint in progress', async () => {
    http
      .expectOne('/api/v1/projects/4/releases')
      .flush([
        release({ id: 1, name: 'R1', state: 'DONE' }),
        release({ id: 2, name: 'R2', state: 'IN_PROGRESS' }),
      ]);
    http.expectOne('/api/v1/projects/4/sprints').flush([
      sprint({ id: 5, releaseId: 2, ref: 'S5', state: 'DONE' }),
      sprint({
        id: 6,
        releaseId: 2,
        ref: 'S6',
        state: 'IN_PROGRESS',
        storyCount: 4,
        doneStoryCount: 1,
      }),
    ]);
    await fixture.whenStable();
    expect(text('kn-portfolio-project-release')).toContain('R2');
    expect(text('kn-portfolio-project-sprint')).toContain('S6');
    expect(text('kn-portfolio-project-sprint')).toContain('portfolios.page.stories');
  });

  it('says when nothing is planned', async () => {
    http.expectOne('/api/v1/projects/4/releases').flush([]);
    http.expectOne('/api/v1/projects/4/sprints').flush([]);
    await fixture.whenStable();
    expect(text('kn-portfolio-project-release')).toBe('portfolios.page.noRelease');
    expect(text('kn-portfolio-project-sprint')).toBe('portfolios.page.noSprint');
  });

  it('says when the user has no access to the project', async () => {
    http.expectOne('/api/v1/projects/4/sprints').flush([]);
    http
      .expectOne('/api/v1/projects/4/releases')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(text('kn-portfolio-project-no-access')).toBe('portfolios.page.noAccess');
  });

  it('says a Kanban project has no releases or sprints', async () => {
    http.expectOne('/api/v1/projects/4/sprints').flush([]);
    http
      .expectOne('/api/v1/projects/4/releases')
      .flush({ code: 'PROJECT_TYPE_MISMATCH' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(text('kn-portfolio-project-kanban')).toBe('portfolios.page.kanban');
    expect(text('kn-portfolio-project-error')).toBeUndefined();
  });

  it('says the plan could not load on another error', async () => {
    http.expectOne('/api/v1/projects/4/sprints').flush([]);
    http
      .expectOne('/api/v1/projects/4/releases')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text('kn-portfolio-project-error')).toBe('common.loadFailed');
    expect(text('kn-portfolio-project-no-access')).toBeUndefined();
  });
});
