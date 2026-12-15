// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Sprint } from '../../../model/planning';
import { Project } from '../../../model/project';
import { ProjectContext } from '../../project/project-context';
import { ProjectSidebar, retrospectiveSprint, sidebarEntryOf } from './project-sidebar';

@Component({ template: '' })
class Blank {}

const project = (patch: Partial<Project> = {}) =>
  ({
    id: 3,
    pkey: 'KAN',
    name: 'Kanop',
    archived: false,
    type: 'SCRUM',
    myRoles: ['TEAM_MEMBER'],
    apps: [],
    ...patch,
  }) as unknown as Project;

const sprint = (id: number, state: Sprint['state'], endDate: string) =>
  ({ id, ref: `S${id}`, state, endDate }) as Sprint;

describe('sidebarEntryOf', () => {
  it.each([
    ['/projects/KAN/board?sprint=S2', 'board'],
    ['/projects/KAN/settings/general', 'general'],
    ['/projects/KAN/settings/team', 'team'],
    ['/projects/KAN/settings', 'general'],
    ['/projects/KAN/settings/unknown', 'general'],
    ['/projects/KAN/settings/repositories', 'code'],
    ['/projects/KAN/settings/apps', 'apps'],
    ['/projects/KAN/retrospective/S9', 'retrospective'],
    ['/teams', null],
  ])('%s -> %s', (url, entry) => {
    expect(sidebarEntryOf(url)).toBe(entry);
  });
});

describe('retrospectiveSprint', () => {
  it('takes the running sprint, else the last finished one, else none', () => {
    const done1 = sprint(1, 'DONE', '2027-01-14');
    const done2 = sprint(2, 'DONE', '2027-01-28');
    expect(retrospectiveSprint([done1, sprint(3, 'IN_PROGRESS', '2027-02-11'), done2])?.id).toBe(3);
    expect(retrospectiveSprint([done2, done1, sprint(4, 'WAIT', '2027-02-25')])?.id).toBe(2);
    expect(retrospectiveSprint([sprint(4, 'WAIT', '2027-02-25')])).toBeNull();
  });
});

describe('ProjectSidebar', () => {
  let fixture: ComponentFixture<ProjectSidebar>;
  let http: HttpTestingController;
  const host = () => fixture.nativeElement as HTMLElement;
  const el = (testId: string) => host().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const entries = () =>
    Array.from(host().querySelectorAll<HTMLElement>('a.entry')).map((entry) =>
      entry.getAttribute('data-testid')!.replace(/^kn-project-|-tab$/g, ''),
    );

  async function render(value: Project): Promise<void> {
    TestBed.inject(ProjectContext).set(value);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProjectSidebar,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectSidebar);
  });

  afterEach(() => http.verify());

  it('renders nothing without a project', async () => {
    await fixture.whenStable();
    expect(el('kn-project-sidebar')).toBeNull();
  });

  it('shows the project, the Scrum planning and development entries, then members and settings', async () => {
    await render(project());
    expect(el('kn-project-name')?.textContent?.trim()).toBe('Kanop');
    expect(el('kn-project-pkey')?.textContent?.trim()).toBe('KAN');
    expect(el('kn-project-archived-badge')).toBeNull();
    expect(entries()).toEqual([
      'planning',
      'backlog',
      'features',
      'board',
      'reports',
      'code',
      'docs',
      'apps',
      'members',
      'settings',
    ]);
    expect(el('kn-project-code-tab')?.getAttribute('href')).toBe(
      '/projects/KAN/settings/repositories',
    );
    expect(el('kn-project-apps-tab')?.getAttribute('href')).toBe('/projects/KAN/settings/apps');
  });

  it('lists the Kanban windows of a Kanban project and hides the code of a visitor', async () => {
    await render(project({ type: 'KANBAN', myRoles: [], archived: true }));
    expect(entries()).toEqual([
      'backlog',
      'features',
      'kanban',
      'reports',
      'docs',
      'apps',
      'members',
      'settings',
    ]);
    expect(el('kn-project-archived-badge')).toBeTruthy();
  });

  it('links the retrospective of the running sprint when the app is on', async () => {
    await render(project({ apps: [{ id: 'retrospective', active: true }] } as Partial<Project>));
    http.expectOne('/api/v1/projects/3/sprints').flush([sprint(8, 'IN_PROGRESS', '2027-03-01')]);
    await fixture.whenStable();
    expect(entries()).toContain('retrospective');
    expect(el('kn-project-retrospective-tab')?.getAttribute('href')).toBe(
      '/projects/KAN/retrospective/S8',
    );
  });

  it('marks the current entry only, Apps rather than Settings on the apps section', async () => {
    await render(project());
    await TestBed.inject(Router).navigateByUrl('/projects/3/settings/apps');
    await fixture.whenStable();
    const current = Array.from(host().querySelectorAll('[aria-current="page"]')).map((entry) =>
      entry.getAttribute('data-testid'),
    );
    expect(current).toEqual(['kn-project-apps-tab']);
    expect(el('kn-project-apps-tab')?.classList).toContain('current');
  });

  it('lists the settings pages under Settings while one of them is shown', async () => {
    await render(project());
    expect(el('kn-project-settings-general-tab')).toBeNull();
    await TestBed.inject(Router).navigateByUrl('/projects/3/settings/team');
    await fixture.whenStable();
    expect(entries().slice(-8)).toEqual([
      'settings',
      'settings-general',
      'settings-preferences',
      'settings-team',
      'settings-columns',
      'settings-templates',
      'settings-notes-templates',
      'settings-actors',
    ]);
    expect(el('kn-project-settings-columns-tab')?.getAttribute('href')).toBe(
      '/projects/KAN/settings/columns',
    );
    expect(el('kn-project-settings-columns-tab')?.textContent).toContain(
      'project.sidebar.entries.columns.SCRUM',
    );
    expect(el('kn-project-settings-team-tab')?.getAttribute('aria-current')).toBe('page');
    expect(el('kn-project-settings-tab')?.hasAttribute('aria-current')).toBe(false);
    expect(el('kn-project-settings-tab')?.classList).toContain('open');
  });

  it('lists the notes templates page in Scrum projects only', async () => {
    await render(project({ type: 'KANBAN' }));
    await TestBed.inject(Router).navigateByUrl('/projects/3/settings/team');
    await fixture.whenStable();
    expect(entries().slice(-2)).toEqual(['settings-templates', 'settings-actors']);
  });

  it('lists the tags page for a scrum master only', async () => {
    await render(project({ myRoles: ['SCRUM_MASTER'] }));
    await TestBed.inject(Router).navigateByUrl('/projects/3/settings/tags');
    await fixture.whenStable();
    expect(entries().slice(-2)).toEqual(['settings-tags', 'settings-actors']);
    expect(el('kn-project-settings-tags-tab')?.getAttribute('aria-current')).toBe('page');
  });

  it('folds to the rail and reports its fold button', async () => {
    await render(project());
    const toggle = vi.fn();
    fixture.componentInstance.toggle.subscribe(toggle);
    expect(el('kn-project-sidebar-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(el('kn-project-sidebar-toggle')?.getAttribute('aria-keyshortcuts')).toBe('[');

    fixture.componentRef.setInput('expanded', false);
    await fixture.whenStable();
    expect(host().querySelector('kn-sidebar')!.classList).not.toContain('expanded');
    expect(el('kn-project-sidebar-toggle')?.getAttribute('aria-expanded')).toBe('false');
    el('kn-project-sidebar-toggle')!.click();
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('has a close button instead of the fold button in the drawer', async () => {
    fixture.componentRef.setInput('drawer', true);
    await render(project());
    expect(el('kn-project-sidebar-toggle')).toBeNull();
    expect(el('kn-project-sidebar-close')).toBeTruthy();
    expect(host().querySelector('kn-sidebar')!.classList).toContain('in-drawer');
  });
});
