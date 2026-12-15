// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Project } from '../../model/project';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../events/testing';
import { ProjectContext } from './project-context';
import { followProject } from './project-live';

@Component({ template: '' })
class Host {
  constructor() {
    followProject();
  }
}

const project = (overrides: Partial<Project> = {}): Project => ({
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: null,
  endDate: null,
  privateProject: true,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles: ['TEAM_MEMBER'],
  owned: false,
  team: { id: 1, name: 'Team' },
  ...overrides,
});

describe('followProject', () => {
  let fixture: ComponentFixture<Host>;
  let events: FakeEvents;
  let context: ProjectContext;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  beforeEach(async () => {
    events = new FakeEvents();
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeEvents(events),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    context = TestBed.inject(ProjectContext);
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    context.set(project());
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function emit(event: ReturnType<typeof kanopEvent>) {
    events.emit(event);
    await fixture.whenStable();
  }

  it('replaces the project changed elsewhere (name, key, privacy) as this user sees it', async () => {
    const renamed = project({ name: 'Kanop 2', pkey: 'KN', privateProject: false });
    await emit(kanopEvent<Project>('project.updated', { projectId: 5, id: 5, item: renamed }));
    expect(context.project()).toEqual(renamed);
    await emit(
      kanopEvent<Project>('project.updated', { projectId: 6, id: 6, item: project({ id: 6 }) }),
    );
    expect(context.project()?.id).toBe(5);
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps the shown project object when an event brings the same data', async () => {
    const shown = context.project();
    await emit(kanopEvent<Project>('project.updated', { projectId: 5, id: 5, item: project() }));
    await emit(kanopEvent<Project>('membership.changed', { projectId: 5, id: 1, item: project() }));
    expect(context.project()).toBe(shown);
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends the user to the projects list when the project is deleted', async () => {
    await emit(kanopEvent('project.deleted', { projectId: 5, id: 5, actorId: 9 }));
    expect(notify).toHaveBeenCalledWith('live.projectDeleted', { appearance: 'warning' });
    expect(context.project()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });

  it('reloads the rights on a role change of the user, with a notice', async () => {
    const promoted = project({ myRoles: ['SCRUM_MASTER'] });
    await emit(kanopEvent<Project>('membership.changed', { projectId: 5, id: 1, item: promoted }));
    expect(context.project()?.myRoles).toEqual(['SCRUM_MASTER']);
    expect(context.isScrumMaster()).toBe(true);
    expect(notify).toHaveBeenCalledWith('live.rolesChanged', { appearance: 'info' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sends the user away when they can no longer read the project', async () => {
    await emit(kanopEvent('membership.changed', { projectId: 6, id: 1, item: null }));
    expect(navigate).not.toHaveBeenCalled();
    await emit(kanopEvent('membership.changed', { projectId: 5, id: 1, item: null }));
    expect(notify).toHaveBeenCalledWith('live.accessLost', { appearance: 'warning' });
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });

  it('reads the project again after a reset, and leaves when it is gone', async () => {
    await emit(kanopEvent('reset'));
    http.expectOne('/api/v1/projects/5').flush(project({ archived: true }));
    await fixture.whenStable();
    expect(context.project()?.archived).toBe(true);
    await emit(kanopEvent('reset'));
    http
      .expectOne('/api/v1/projects/5')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });
});
