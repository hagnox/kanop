// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { TranslatedTitleStrategy } from '../../../core/title/translated-title-strategy';
import { PROJECTS_ROUTES } from '../projects.routes';
import { PROJECT_TABS } from '../../../core/project/project-tabs';
import { ProjectLayout } from './project-layout';

describe('ProjectLayout', () => {
  let fixture: ComponentFixture<ProjectLayout>;
  let http: HttpTestingController;

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  const create = async (id: string) => {
    await TestBed.configureTestingModule({
      imports: [
        ProjectLayout,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectLayout);
    await fixture.whenStable();
  };

  it('names the project key in the page title while open', async () => {
    await create('5');
    http.expectOne('/api/v1/projects/5').flush({
      id: 5,
      pkey: 'KAN',
      name: 'Kanop',
      archived: false,
      myRoles: [],
      owner: { id: 1 },
    });
    await fixture.whenStable();
    const title = TestBed.inject(TranslatedTitleStrategy);
    expect(title.detail()).toBe('KAN');
    fixture.destroy();
    expect(title.detail()).toBeNull();
  });

  it('titles every tab with its tab label', () => {
    const children = PROJECTS_ROUTES.find((route) => route.path === ':id')?.children ?? [];
    for (const { id } of PROJECT_TABS) {
      expect(children.find((route) => route.path === id)?.title).toBe(`project.tabs.${id}`);
    }
  });

  it('shows the not found state on 404', async () => {
    await create('42');
    http
      .expectOne('/api/v1/projects/42')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el('kn-project-not-found')).toBeTruthy();
    expect(el('kn-project-not-found-message')).toBeTruthy();
    expect(el('kn-project-back-link')?.getAttribute('href')).toBe('/projects');
    expect(el('kn-project-back-link')?.getAttribute('appearance')).toBe('primary');
    expect(el('kn-project-backlog-tab')).toBeNull();
  });

  it('shows the not found state for a segment that names no project, without calling the API', async () => {
    await create('a-b');
    await fixture.whenStable();
    http.expectNone((r) => r.url.startsWith('/api/v1/projects'));
    expect(el('kn-project-not-found')).toBeTruthy();
  });

  it('shows an error state with a retry on a server error', async () => {
    await create('42');
    http
      .expectOne('/api/v1/projects/42')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el('kn-project-error')).toBeTruthy();
    el('kn-project-retry-button')!.click();
    http
      .expectOne('/api/v1/projects/42')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el('kn-project-not-found')).toBeTruthy();
  });
});
