// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ProjectType } from '../../model/project';
import { ProjectContext } from './project-context';
import { projectTypeGuard } from './project-type-guard';

@Component({ template: '' })
class Page {}

describe('projectTypeGuard', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let notices: string[];

  beforeEach(async () => {
    notices = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: TuiNotificationService,
          useValue: { open: (text: string) => (notices.push(text), of(undefined)) },
        },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'projects/:id',
            children: [
              { path: 'backlog', component: Page },
              { path: 'planning', canMatch: [projectTypeGuard('SCRUM')], component: Page },
              { path: 'kanban', canMatch: [projectTypeGuard('KANBAN')], component: Page },
            ],
          },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
  });

  const open = async (url: string, type: ProjectType | null, ref: string | number = 'KAN') => {
    const navigation = harness.navigateByUrl(url);
    if (type) {
      await vi.waitFor(() =>
        http.expectOne(`/api/v1/projects/${ref}`).flush({ id: 5, pkey: 'KAN', type }),
      );
    }
    await navigation;
    return TestBed.inject(ProjectContext);
  };

  const url = () => TestBed.inject(Router).url;

  it('loads the project then lets a Scrum project reach planning', async () => {
    await open('/projects/KAN/planning', 'SCRUM');
    expect(url()).toBe('/projects/KAN/planning');
    expect(notices).toEqual([]);
    expect(TestBed.inject(ProjectContext).project()?.id).toBe(5);
  });

  it('sends a Kanban project away from planning to its backlog, with a notice', async () => {
    await open('/projects/KAN/planning', 'KANBAN');
    expect(url()).toBe('/projects/KAN/backlog');
    expect(notices).toEqual(['project.typeRedirect.planning']);
  });

  it('sends a Scrum project away from the Kanban board', async () => {
    await open('/projects/KAN/kanban', 'SCRUM');
    expect(url()).toBe('/projects/KAN/backlog');
    expect(notices).toEqual(['project.typeRedirect.kanban']);
  });

  it('lets a Kanban project reach its board without loading it again', async () => {
    await open('/projects/KAN/kanban', 'KANBAN');
    expect(url()).toBe('/projects/KAN/kanban');
    await harness.navigateByUrl('/projects/KAN/backlog');
    await harness.navigateByUrl('/projects/KAN/kanban');
    http.verify();
    expect(url()).toBe('/projects/KAN/kanban');
  });

  it('sends a project opened by its id to the backlog by its key', async () => {
    await open('/projects/5/kanban', 'SCRUM', 5);
    expect(url()).toBe('/projects/KAN/backlog');
  });

  it('matches when the project cannot be loaded, the layout shows the error', async () => {
    const navigation = harness.navigateByUrl('/projects/KAN/planning');
    await vi.waitFor(() =>
      http.expectOne('/api/v1/projects/KAN').flush(null, { status: 404, statusText: 'Not Found' }),
    );
    await navigation;
    expect(url()).toBe('/projects/KAN/planning');
  });
});
