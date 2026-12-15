// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Project, ProjectRole } from '../../model/project';
import { story, task } from '../backlog/testing';
import { Auth } from '../auth/auth';
import { ProjectContext } from './project-context';

const user = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin: false };

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: 5,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: [],
    owned: false,
    team: { id: 1, name: 'Team' },
    ...overrides,
  };
}

describe('ProjectContext', () => {
  let context: ProjectContext;
  let auth: Auth;
  let http: HttpTestingController;

  const withRoles = (roles: ProjectRole[], overrides: Partial<Project> = {}) =>
    context.set(project({ myRoles: roles, ...overrides }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    context = TestBed.inject(ProjectContext);
    auth = TestBed.inject(Auth);
    http = TestBed.inject(HttpTestingController);
    auth.me.set(user);
  });

  it('knows which apps act in the open project, and who switches them', () => {
    context.set(
      project({
        myRoles: ['PRODUCT_OWNER'],
        apps: [{ id: 'forge-automation', active: true }],
      }),
    );
    expect(context.isAppActive('forge-automation')).toBe(true);
    expect(context.isAppActive('absent')).toBe(false);
    expect(context.canManageApps()).toBe(true);
    context.set(project({ myRoles: ['TEAM_MEMBER'] }));
    expect(context.isAppActive('forge-automation')).toBe(false);
    expect(context.canManageApps()).toBe(false);
  });

  it('lets a scrum master edit and manage members, but not delete', () => {
    withRoles(['SCRUM_MASTER']);
    expect(context.canEdit()).toBe(true);
    expect(context.canManageMembers()).toBe(true);
    expect(context.canArchive()).toBe(true);
    expect(context.canDelete()).toBe(false);
    expect(context.canLeave()).toBe(true);
  });

  it('treats the owner as product owner and scrum master and allows delete', () => {
    withRoles(['PRODUCT_OWNER', 'SCRUM_MASTER'], { owned: true });
    expect(context.isProductOwner()).toBe(true);
    expect(context.canEdit()).toBe(true);
    expect(context.canDelete()).toBe(true);
    expect(context.canLeave()).toBe(false);
  });

  it('lets only the owner or an admin change the visibility', () => {
    withRoles(['SCRUM_MASTER']);
    expect(context.canChangeVisibility()).toBe(false);
    withRoles(['PRODUCT_OWNER', 'SCRUM_MASTER'], { owned: true });
    expect(context.canChangeVisibility()).toBe(true);
    withRoles(['SCRUM_MASTER'], { archived: true, owned: true });
    expect(context.canChangeVisibility()).toBe(false);
    withRoles([]);
    auth.me.set({ ...user, admin: true });
    expect(context.canChangeVisibility()).toBe(true);
  });

  it('gives team members and stakeholders no write access', () => {
    withRoles(['TEAM_MEMBER']);
    expect(context.canEdit()).toBe(false);
    withRoles(['STAKEHOLDER'], { privateProject: true });
    expect(context.canEdit()).toBe(false);
    expect(context.canEditProductBacklog()).toBe(false);
  });

  it('blocks writes on an archived project and offers unarchive to admins only', () => {
    withRoles(['SCRUM_MASTER'], { archived: true, owned: true });
    expect(context.canEdit()).toBe(false);
    expect(context.canArchive()).toBe(false);
    expect(context.canUnarchive()).toBe(false);
    expect(context.canDelete()).toBe(true);
    auth.me.set({ ...user, admin: true });
    expect(context.canUnarchive()).toBe(true);
  });

  it('keeps write actions available to an admin on an archived project', () => {
    withRoles([], { archived: true });
    auth.me.set({ ...user, admin: true });
    expect(context.canEdit()).toBe(true);
    expect(context.canEditProductBacklog()).toBe(true);
    expect(context.canManageMembers()).toBe(true);
  });

  it('hides everything from a non-member of a public project', () => {
    withRoles([]);
    expect(context.canEdit()).toBe(false);
    expect(context.canLeave()).toBe(false);
  });

  it('loads a project and flags 404 as not found', () => {
    context.load(5).subscribe();
    http.expectOne('/api/v1/projects/5').flush(project());
    expect(context.project()?.pkey).toBe('KAN');
    expect(context.notFound()).toBe(false);

    context.load(6).subscribe();
    expect(context.project()).toBeNull();
    http
      .expectOne('/api/v1/projects/6')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    expect(context.notFound()).toBe(true);
    expect(context.loading()).toBe(false);
  });

  it('flags other failures separately', () => {
    context.load(7).subscribe();
    http.expectOne('/api/v1/projects/7').flush({}, { status: 500, statusText: 'Server Error' });
    expect(context.failed()).toBe(true);
    expect(context.notFound()).toBe(false);
  });
  it('lets any member create a story but not outsiders or archived projects', () => {
    withRoles(['STAKEHOLDER'], { privateProject: true });
    expect(context.canCreateStory()).toBe(true);
    withRoles([]);
    expect(context.canCreateStory()).toBe(false);
    withRoles(['TEAM_MEMBER'], { archived: true });
    expect(context.canCreateStory()).toBe(false);
    auth.me.set({ ...user, admin: true });
    expect(context.canCreateStory()).toBe(true);
  });

  it('lets any member comment, stakeholders included, but not on archived projects', () => {
    withRoles(['STAKEHOLDER'], { privateProject: true });
    expect(context.canComment()).toBe(true);
    withRoles([]);
    expect(context.canComment()).toBe(false);
    withRoles(['PRODUCT_OWNER'], { archived: true });
    expect(context.canComment()).toBe(false);
  });

  it('reserves backlog and feature management to the product owner', () => {
    withRoles(['PRODUCT_OWNER']);
    expect(context.canManageBacklog()).toBe(true);
    expect(context.canManageFeatures()).toBe(true);
    withRoles(['SCRUM_MASTER']);
    expect(context.canManageBacklog()).toBe(false);
    withRoles(['TEAM_MEMBER']);
    expect(context.canManageFeatures()).toBe(false);
    withRoles(['SCRUM_MASTER'], { owned: true });
    expect(context.canManageBacklog()).toBe(true);
  });

  it('lets product owner, scrum master and team members estimate and manage tests', () => {
    for (const role of ['PRODUCT_OWNER', 'SCRUM_MASTER', 'TEAM_MEMBER'] as const) {
      withRoles([role]);
      expect(context.canEstimate()).toBe(true);
      expect(context.canManageAcceptanceTests()).toBe(true);
    }
    withRoles(['STAKEHOLDER'], { privateProject: true });
    expect(context.canEstimate()).toBe(false);
    expect(context.canManageAcceptanceTests()).toBe(false);
    withRoles(['TEAM_MEMBER'], { archived: true });
    expect(context.canManageAcceptanceTests()).toBe(false);
  });

  it('derives story actions from the roles and the story creator', () => {
    withRoles(['TEAM_MEMBER']);
    expect(context.storyActions(story({ state: 'SUGGESTED' })).edit).toBe(false);
    expect(context.storyActions(story({ state: 'SUGGESTED', creator: { ...user } })).edit).toBe(
      true,
    );
    expect(context.storyActions(story({ state: 'ACCEPTED' })).estimate).toBe(true);
    withRoles(['PRODUCT_OWNER']);
    expect(context.storyActions(story({ state: 'SUGGESTED' })).accept).toBe(true);
  });

  it('lets a product owner or scrum master plan, but not team members or stakeholders', () => {
    withRoles(['PRODUCT_OWNER']);
    expect(context.canPlan()).toBe(true);
    withRoles(['SCRUM_MASTER']);
    expect(context.canManageReleases()).toBe(true);
    expect(context.canManageSprints()).toBe(true);
    expect(context.canPlanStories()).toBe(true);
    withRoles(['TEAM_MEMBER']);
    expect(context.canPlan()).toBe(false);
    withRoles(['STAKEHOLDER'], { privateProject: true });
    expect(context.canPlan()).toBe(false);
    withRoles([], { owned: true });
    expect(context.canPlan()).toBe(true);
  });

  it('blocks planning on an archived project except for an admin', () => {
    withRoles(['SCRUM_MASTER'], { archived: true });
    expect(context.canPlan()).toBe(false);
    auth.me.set({ ...user, admin: true });
    expect(context.canPlan()).toBe(true);
  });
  describe('task rules', () => {
    const running = { sprintState: 'IN_PROGRESS', storyState: 'IN_PROGRESS' } as const;
    const mine = { id: 1, username: 'u', firstName: 'U', lastName: 'U' };
    const theirs = { id: 2, username: 'o', firstName: 'O', lastName: 'O' };

    it('lets a team member move unassigned and own tasks only', () => {
      withRoles(['TEAM_MEMBER']);
      expect(context.taskActions(task({ responsible: null }), running).changeState).toBe(true);
      expect(context.taskActions(task({ responsible: mine }), running).changeState).toBe(true);
      const foreign = task({ responsible: theirs, creator: theirs });
      expect(context.taskActions(foreign, running).changeState).toBe(false);
    });

    it('lets a creator act on a task assigned to someone else', () => {
      withRoles(['TEAM_MEMBER']);
      const created = task({ responsible: theirs, creator: mine });
      expect(context.taskActions(created, running).changeState).toBe(true);
      expect(context.taskActions(created, running).remove).toBe(true);
    });

    it('lets PO and SM act on any task and delete done tasks', () => {
      const foreign = task({ state: 'DONE', responsible: theirs, creator: theirs });
      withRoles(['PRODUCT_OWNER']);
      expect(context.taskActions(foreign, running).remove).toBe(true);
      withRoles(['SCRUM_MASTER']);
      expect(context.taskActions(foreign, running).changeState).toBe(true);
      withRoles(['TEAM_MEMBER']);
      expect(context.taskActions(foreign, running).remove).toBe(false);
    });

    it('lets an admin release a task of someone else', () => {
      const foreign = task({ responsible: theirs });
      withRoles(['TEAM_MEMBER']);
      expect(context.taskActions(foreign, running).release).toBe(false);
      auth.me.set({ ...user, admin: true });
      expect(context.taskActions(foreign, running).release).toBe(true);
    });

    it('gives stakeholders and archived projects no task action', () => {
      withRoles(['STAKEHOLDER'], { privateProject: true });
      expect(context.taskActions(task(), running).edit).toBe(false);
      expect(context.canCreateTask('IN_PROGRESS', null)).toBe(false);
      withRoles(['TEAM_MEMBER'], { archived: true });
      expect(context.taskActions(task(), running).edit).toBe(false);
      expect(context.canWriteTasks()).toBe(false);
    });

    it('allows creating tasks except in done sprints and done stories', () => {
      withRoles(['TEAM_MEMBER']);
      expect(context.canCreateTask('IN_PROGRESS', 'IN_PROGRESS')).toBe(true);
      expect(context.canCreateTask('WAIT', null)).toBe(true);
      expect(context.canCreateTask('DONE', null)).toBe(false);
      expect(context.canCreateTask('IN_PROGRESS', 'DONE')).toBe(false);
    });
  });

  it('exposes the project type, Scrum when missing', () => {
    expect(context.type()).toBe('SCRUM');
    context.set(project({ type: 'KANBAN' }));
    expect(context.type()).toBe('KANBAN');
    expect(context.isKanban()).toBe(true);
    expect(context.isScrum()).toBe(false);
    context.set(project());
    expect(context.isScrum()).toBe(true);
  });

  it('keeps the loaded project for the same id and loads another one', () => {
    context.set(project({ id: 5 }));
    let result: Project | null = null;
    context.ensureLoaded(5).subscribe((value) => (result = value));
    expect(result!.id).toBe(5);
    http.expectNone('/api/v1/projects/5');
    context.ensureLoaded(6).subscribe();
    http.expectOne('/api/v1/projects/6').flush(project({ id: 6 }));
    expect(context.project()?.id).toBe(6);
  });

  it('hides the sprint moves of a story in a Kanban project', () => {
    withRoles(['PRODUCT_OWNER'], { type: 'KANBAN' });
    expect(context.storyActions(story({ state: 'PLANNED' })).sprintMoves).toBe(false);
    withRoles(['PRODUCT_OWNER']);
    expect(context.storyActions(story({ state: 'PLANNED' })).sprintMoves).toBe(true);
  });

  it('splits the forge rights: PO / SM manage, members read repositories, others nothing', () => {
    withRoles(['SCRUM_MASTER']);
    expect(context.canViewScmSettings()).toBe(true);
    expect(context.canManageScm()).toBe(true);
    withRoles(['TEAM_MEMBER']);
    expect(context.canViewScmSettings()).toBe(false);
    expect(context.canManageScm()).toBe(false);
    expect(context.canViewRepositories()).toBe(true);
    withRoles([]);
    expect(context.canViewRepositories()).toBe(false);
    withRoles(['PRODUCT_OWNER'], { archived: true });
    expect(context.canViewScmSettings()).toBe(true);
    expect(context.canManageScm()).toBe(false);
  });
});
