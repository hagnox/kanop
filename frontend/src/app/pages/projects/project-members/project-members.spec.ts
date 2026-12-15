// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { Member, Project } from '../../../model/project';
import { UserSearch } from '../../../shared/user-search/user-search';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { ProjectMembers } from './project-members';

const user = (id: number, username: string) => ({
  id,
  username,
  firstName: username,
  lastName: 'X',
});

const project: Project = {
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: null,
  endDate: null,
  privateProject: false,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: user(1, 'owner'),
  myRoles: ['SCRUM_MASTER'],
  owned: false,
  team: { id: 1, name: 'Team' },
};

const member = (patch: Partial<Member> & Pick<Member, 'user' | 'roles'>): Member => ({
  teamRole: null,
  owner: false,
  source: null,
  ...patch,
});

const members: Member[] = [
  member({
    user: user(1, 'owner'),
    roles: ['PRODUCT_OWNER', 'SCRUM_MASTER'],
    teamRole: 'SCRUM_MASTER',
    owner: true,
  }),
  member({ user: user(2, 'me'), roles: ['SCRUM_MASTER'], teamRole: 'SCRUM_MASTER' }),
  member({ user: user(3, 'bob'), roles: ['TEAM_MEMBER'], teamRole: 'TEAM_MEMBER' }),
  member({ user: user(6, 'paula'), roles: ['PRODUCT_OWNER'] }),
];

describe('ProjectMembers', () => {
  let fixture: ComponentFixture<ProjectMembers>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const confirm = vi.fn((..._args: unknown[]) => of(true));
  const notify = vi.fn((..._args: unknown[]) => of(null));
  type Internals = {
    selectedUser: { set(v: unknown): void };
    newRoleSet: { set(v: string): void };
    roleSets(): string[];
    add(): void;
    changeRoles(m: Member, set: string): void;
  };
  const internals = () => fixture.componentInstance as unknown as Internals;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  const start = async (p: Project = project) => {
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(p);
    fixture = TestBed.createComponent(ProjectMembers);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/members').flush(members);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    confirm.mockClear();
    notify.mockClear();
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ProjectMembers,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              roleSets: { TM: 'Team member', SM: 'Scrum Master' },
              project: {
                members: {
                  removeTitle: 'Remove {{ name }} from {{ project }}?',
                  removeTeamTitle: 'Remove {{ name }} from team {{ team }}?',
                  leaveTitle: 'Leave {{ project }}?',
                  leaveTeamTitle: 'Leave the team {{ team }}?',
                },
              },
              errors: { MANAGED_BY_MAPPING: 'Managed by a mapping' },
            },
            fr: { roleSets: { TM: 'Membre de l’équipe', SM: 'Scrum Master' } },
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  it('lists members; the owner has no controls, others can be changed or removed', async () => {
    await start();
    expect(el('kn-project-members-row-owner')).toBeTruthy();
    expect(el('kn-project-members-owner-badge')).toBeTruthy();
    expect(el('kn-project-members-table')?.classList).toContain('kn-stacked-table');
    expect(el('kn-project-members-team-role')?.getAttribute('data-label')).toBe(
      'project.members.teamRole',
    );
    expect(el('kn-project-members-role-select-owner')).toBeNull();
    expect(el('kn-project-members-role-select-bob')).toBeTruthy();
    expect(el('kn-project-members-remove-button-bob')).toBeTruthy();
    expect(el('kn-project-members-remove-button-owner')).toBeNull();
    expect(el('kn-project-members-remove-button-me')).toBeNull();
    expect(el('kn-project-members-leave-button')).toBeTruthy();
  });

  it('marks mapping-managed rows and disables their role select and remove button', async () => {
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(project);
    fixture = TestBed.createComponent(ProjectMembers);
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/members')
      .flush([...members.slice(0, 2), { ...members[2], source: 'ldap' }]);
    await fixture.whenStable();
    const row = el('kn-project-members-row-bob')!;
    expect(
      row.querySelector('[data-testid="kn-project-members-managed-badge"]')?.textContent,
    ).toContain('project.members.managedBy');
    expect((el('kn-project-members-role-select-bob') as HTMLInputElement).disabled).toBe(true);
    expect((el('kn-project-members-remove-button-bob') as HTMLButtonElement).disabled).toBe(true);
    expect(
      el('kn-project-members-row-me')!.querySelector(
        '[data-testid="kn-project-members-managed-badge"]',
      ),
    ).toBeNull();
  });

  it('shows the translated MANAGED_BY_MAPPING conflict', async () => {
    await start();
    internals().changeRoles(members[2], 'SM');
    http
      .expectOne('/api/v1/projects/5/members/3')
      .flush({ code: 'MANAGED_BY_MAPPING' }, { status: 409, statusText: 'Conflict' });
    expect(notify).toHaveBeenCalledWith('Managed by a mapping', { appearance: 'negative' });
  });

  it('is read only without manage rights, but members can still leave', async () => {
    await start({ ...project, myRoles: ['TEAM_MEMBER'] });
    expect(el('kn-project-members-add-form')).toBeNull();
    expect(el('kn-project-members-role-select-bob')).toBeNull();
    expect(el('kn-project-members-leave-button')).toBeTruthy();
  });

  it('shows the archived notice and hides write actions on an archived project', async () => {
    await start({ ...project, archived: true });
    expect(el('kn-project-members-archived-notice')?.textContent).toContain(
      'project.members.archivedNotice',
    );
    expect(el('kn-project-members-add-form')).toBeNull();
    expect(el('kn-project-members-role-select-bob')).toBeNull();
    expect(el('kn-project-members-remove-button-bob')).toBeNull();
    expect(el('kn-project-members-leave-button')).toBeTruthy();
  });

  it('drops the actions column when no row offers an action', async () => {
    await start({ ...project, archived: true, owned: true });
    const table = el('kn-project-members-table')!;
    expect(table.querySelectorAll('thead th').length).toBe(3);
    expect(table.querySelector('tbody tr')!.querySelectorAll('td').length).toBe(3);
  });

  it('shows the administrator variant of the archived notice', async () => {
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: true,
    });
    TestBed.inject(ProjectContext).set({ ...project, archived: true });
    fixture = TestBed.createComponent(ProjectMembers);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/members').flush(members);
    await fixture.whenStable();
    expect(el('kn-project-members-archived-notice')?.textContent).toContain(
      'common.archivedAdminNotice',
    );
    expect(el('kn-project-members-add-form')).toBeTruthy();
  });

  it('offers the stakeholder role set on private projects only', async () => {
    await start();
    expect(internals().roleSets()).not.toContain('SH');
    TestBed.inject(ProjectContext).set({ ...project, privateProject: true });
    expect(internals().roleSets()).toContain('SH');
  });

  it('passes the member ids to the user search and enables Add once a user is picked', async () => {
    await start();
    const search = fixture.debugElement.query(By.directive(UserSearch))
      .componentInstance as UserSearch;
    expect(search.exclude()).toEqual([1, 2, 3, 6]);
    const add = el('kn-project-members-add-button') as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    search.selected.set(user(4, 'bobby'));
    fixture.detectChanges();
    expect(add.disabled).toBe(false);
  });

  it('adds the selected user with the chosen role set', async () => {
    await start();
    internals().selectedUser.set(user(4, 'bobby'));
    internals().newRoleSet.set('PO_SM');
    internals().add();
    const req = http.expectOne('/api/v1/projects/5/members/4');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ roles: ['PRODUCT_OWNER', 'SCRUM_MASTER'] });
    req.flush(
      member({
        user: user(4, 'bobby'),
        roles: ['PRODUCT_OWNER', 'SCRUM_MASTER'],
        teamRole: 'SCRUM_MASTER',
      }),
    );
    await fixture.whenStable();
    expect(el('kn-project-members-row-bobby')).toBeTruthy();
    expect(notify).toHaveBeenCalledWith('project.members.roleUpdated project.members.teamWide', {
      appearance: 'positive',
    });
  });

  it('changes roles and removes a member after confirmation', async () => {
    await start();
    internals().changeRoles(members[2], 'SM');
    const put = http.expectOne('/api/v1/projects/5/members/3');
    expect(put.request.body).toEqual({ roles: ['SCRUM_MASTER'] });
    put.flush(member({ user: members[2].user, roles: ['SCRUM_MASTER'], teamRole: 'SCRUM_MASTER' }));
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith('project.members.roleUpdated project.members.teamWide', {
      appearance: 'positive',
    });

    el('kn-project-members-remove-button-bob')!.click();
    expect(confirm).toHaveBeenCalledTimes(1);
    const options = confirm.mock.calls[0][1] as { label: string; data: { yes: string } };
    expect(options.label).toBe('Remove bob X from team Team?');
    expect(options.data.yes).toBe('project.members.removeTeam');
    expect((options.data as unknown as { content: string }).content).toBe(
      'project.members.removeTeamConfirm',
    );
    expect(http.expectOne('/api/v1/projects/5/members/3').request.method).toBe('DELETE');
  });

  it('shows the team role and the project roles apart, and the team notice', async () => {
    await start();
    const cell = (username: string, testId: string) =>
      el(`kn-project-members-row-${username}`)?.querySelector(`[data-testid="${testId}"]`)
        ?.textContent ?? '';
    expect(cell('owner', 'kn-project-members-team-role')).toContain('roles.SCRUM_MASTER');
    expect(cell('owner', 'kn-project-members-project-roles')).toContain('roles.PRODUCT_OWNER');
    expect(cell('bob', 'kn-project-members-team-role')).toContain('roles.TEAM_MEMBER');
    expect(cell('bob', 'kn-project-members-project-roles')).toContain('project.members.noRole');
    expect(cell('paula', 'kn-project-members-team-role')).toContain('project.members.noRole');
    expect(cell('paula', 'kn-project-members-project-roles')).toContain('roles.PRODUCT_OWNER');
    expect(el('kn-project-members-team-notice')?.textContent).toContain(
      'project.members.teamNotice',
    );
    expect(el('kn-project-members-team-link')?.getAttribute('href')).toBe('/teams/1');
  });

  it('marks the team owner from the member row, not from the project', async () => {
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(project);
    fixture = TestBed.createComponent(ProjectMembers);
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/members')
      .flush([{ ...members[0], owner: false }, members[1], { ...members[2], owner: true }]);
    await fixture.whenStable();
    expect(el('kn-project-members-role-select-owner')).toBeTruthy();
    expect(el('kn-project-members-role-select-bob')).toBeNull();
    expect(
      el('kn-project-members-row-bob')?.querySelector(
        '[data-testid="kn-project-members-owner-badge"]',
      ),
    ).toBeTruthy();
  });

  it('explains that removing a member outside the team only touches this project', async () => {
    await start();
    expect(el('kn-project-members-remove-button-paula')?.textContent?.trim()).toBe(
      'project.members.remove',
    );
    expect(el('kn-project-members-remove-button-bob')?.textContent?.trim()).toBe(
      'project.members.removeTeam',
    );
    el('kn-project-members-remove-button-paula')?.click();
    const options = confirm.mock.calls[0][1] as {
      label: string;
      data: { content: string; yes: string };
    };
    expect(options.label).toBe('Remove paula X from KAN?');
    expect(options.data.content).toBe('project.members.removeConfirm');
    expect(options.data.yes).toBe('project.members.remove');
  });

  it('leaves the project and goes back to the list', async () => {
    await start();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(el('kn-project-members-leave-button')?.textContent?.trim()).toBe(
      'project.members.leaveTeam',
    );
    el('kn-project-members-leave-button')!.click();
    const options = confirm.mock.calls[0][1] as {
      label: string;
      data: { content: string; yes: string };
    };
    expect(options.label).toBe('Leave the team Team?');
    expect(options.data.content).toBe('project.members.leaveTeamConfirm');
    expect(options.data.yes).toBe('project.members.leaveTeam');
    http
      .expectOne('/api/v1/projects/5/members/2')
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });

  it('uses the project texts when someone outside the team leaves', async () => {
    TestBed.inject(Auth).me.set({
      id: 6,
      username: 'paula',
      email: 'p@x.io',
      firstName: 'P',
      lastName: 'X',
      admin: false,
    });
    TestBed.inject(ProjectContext).set({ ...project, myRoles: ['PRODUCT_OWNER'] });
    fixture = TestBed.createComponent(ProjectMembers);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/members').flush(members);
    await fixture.whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(el('kn-project-members-leave-button')?.textContent?.trim()).toBe(
      'project.members.leave',
    );
    el('kn-project-members-leave-button')!.click();
    const options = confirm.mock.calls[0][1] as {
      label: string;
      data: { content: string; yes: string };
    };
    expect(options.label).toBe('Leave KAN?');
    expect(options.data.content).toBe('project.members.leaveConfirm');
    expect(options.data.yes).toBe('project.members.leave');
    http
      .expectOne('/api/v1/projects/5/members/6')
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });

  it('re-translates the selected role label when the language changes', async () => {
    await start();
    const select = () => el('kn-project-members-role-select-bob') as HTMLInputElement;
    expect(select().value).toBe('Team member');
    TestBed.inject(TranslocoService).setActiveLang('fr');
    await fixture.whenStable();
    expect(select().value).toBe('Membre de l’équipe');
  });

  it('reads the list again when members or the team change elsewhere, once per burst', async () => {
    await start();
    // Past the debounce of the refresh.
    const quiet = () => new Promise((resolve) => setTimeout(resolve, 250));
    const nina = member({ user: user(7, 'nina'), roles: ['TEAM_MEMBER'], teamRole: 'TEAM_MEMBER' });
    events.emit(kanopEvent('member.changed', { projectId: 5, id: 7, item: nina, actorId: 1 }));
    events.emit(kanopEvent('member.changed', { projectId: 5, id: 3, item: null, actorId: 1 }));
    await quiet();
    await fixture.whenStable();
    expect(el('kn-project-members-loading')).toBeNull();
    http.expectOne('/api/v1/projects/5/members').flush([...members, nina]);
    await fixture.whenStable();
    expect(el('kn-project-members-row-nina')).toBeTruthy();

    events.emit(kanopEvent('team.updated', { projectId: 5, id: 1, actorId: 1 }));
    await quiet();
    http.expectOne('/api/v1/projects/5/members').flush(members);
    await fixture.whenStable();
    expect(el('kn-project-members-row-nina')).toBeNull();

    events.emit(kanopEvent('member.changed', { projectId: 6, id: 7, item: nina }));
    events.emit(kanopEvent('story.created', { projectId: 5, id: 3 }));
    await quiet();
    http.expectNone('/api/v1/projects/5/members');
  });

  it('does not reload the list when only the project itself changes', async () => {
    await start();
    TestBed.inject(ProjectContext).set({ ...project, name: 'Renamed' });
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/members');
  });
});
