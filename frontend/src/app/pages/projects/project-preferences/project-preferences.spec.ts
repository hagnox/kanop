// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { Project, ProjectPreferences as Preferences } from '../../../model/project';
import { ProjectPreferences } from './project-preferences';

const project: Project = {
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: '2026-01-15',
  endDate: null,
  privateProject: false,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles: ['PRODUCT_OWNER'],
  owned: false,
  team: { id: 1, name: 'Team' },
};

const preferences: Preferences = {
  noEstimation: false,
  autoDoneStory: true,
  assignOnCreateTask: false,
  assignOnBeginTask: true,
  urgentTaskLimit: 0,
  sprintDurationDays: 14,
  timeZone: null,
  effectiveTimeZone: 'Europe/Paris',
  displayUrgentTasks: true,
  displayRecurrentTasks: true,
};

describe('ProjectPreferences', () => {
  let fixture: ComponentFixture<ProjectPreferences>;
  let http: HttpTestingController;
  const notify = vi.fn((..._args: unknown[]) => of(null));

  const el = <T extends HTMLElement = HTMLInputElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const show = async (shown: Project) => {
    TestBed.inject(ProjectContext).set(shown);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        ProjectPreferences,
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
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectPreferences);
  });

  afterEach(() => http.verify());

  it('shows the preferences and saves a change for the product owner', async () => {
    await show(project);
    expect(el('kn-project-preferences-loading')).toBeTruthy();
    http.expectOne('/api/v1/projects/5/preferences').flush(preferences);
    await fixture.whenStable();
    expect(el('kn-project-preferences-autoDoneStory-switch')?.checked).toBe(true);
    expect(el('kn-project-preferences-time-zone-hint')?.textContent).toContain(
      'project.preferences.timeZoneHint',
    );
    expect(el('kn-project-preferences-urgent-limit-input')).toBeTruthy();
    el('kn-project-preferences-displayUrgentTasks-switch')!.click();
    await fixture.whenStable();
    expect(el('kn-project-preferences-urgent-limit-input')).toBeNull();
    el('kn-project-preferences-displayUrgentTasks-switch')!.click();
    await fixture.whenStable();
    expect(el('kn-project-preferences-readonly')).toBeNull();

    el('kn-project-preferences-autoDoneStory-switch')!.click();
    el<HTMLButtonElement>('kn-project-preferences-save-button')!.click();
    const put = http.expectOne('/api/v1/projects/5/preferences');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      noEstimation: false,
      autoDoneStory: false,
      assignOnCreateTask: false,
      assignOnBeginTask: true,
      displayUrgentTasks: true,
      displayRecurrentTasks: true,
      urgentTaskLimit: 0,
      sprintDurationDays: 14,
      timeZone: '',
    });
    put.flush({ ...preferences, autoDoneStory: false });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith('project.preferences.saved', { appearance: 'positive' });
  });

  it('is read only for a team member', async () => {
    await show({ ...project, myRoles: ['TEAM_MEMBER'] });
    http.expectOne('/api/v1/projects/5/preferences').flush(preferences);
    await fixture.whenStable();
    expect(el('kn-project-preferences-readonly')).toBeTruthy();
    expect(el('kn-project-preferences-save-button')).toBeNull();
    expect(el('kn-project-preferences-autoDoneStory-switch')?.disabled).toBe(true);
  });

  it('reports a load failure and retries', async () => {
    await show(project);
    http
      .expectOne('/api/v1/projects/5/preferences')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el('kn-project-preferences-error')).toBeTruthy();
    el<HTMLButtonElement>('kn-project-preferences-retry-button')!.click();
    http.expectOne('/api/v1/projects/5/preferences').flush(preferences);
    await fixture.whenStable();
    expect(el('kn-project-preferences-form')).toBeTruthy();
  });
});
