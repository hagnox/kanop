// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { team, teamMember, teamUser } from '../../../core/team/testing';
import { Project } from '../../../model/project';
import { Team } from '../../../model/team';
import { ProjectTeamSettings } from './project-team-settings';

const project = (patch: Partial<Project> = {}): Project => ({
  id: 3,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: '2026-01-01',
  endDate: null,
  privateProject: true,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: teamUser(1, 'alice'),
  myRoles: ['PRODUCT_OWNER', 'SCRUM_MASTER'],
  owned: true,
  team: { id: 4, name: 'Core' },
  ...patch,
});

describe('ProjectTeamSettings', () => {
  let fixture: ComponentFixture<ProjectTeamSettings>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function render(value: Project, meId = 1, current: Team = team()) {
    bed = await configureAdminTest(ProjectTeamSettings, [provideRouter([])]);
    TestBed.inject(Auth).me.set({
      id: meId,
      username: 'u' + meId,
      email: 'u@x.io',
      firstName: 'U',
      lastName: 'X',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(value);
    fixture = TestBed.createComponent(ProjectTeamSettings);
    fixture.componentRef.setInput('projectId', value.id);
    await fixture.whenStable();
    bed.http.expectOne('/api/v1/projects/3/team').flush(current);
  }

  afterEach(() => bed.http.verify());

  it('lets the owner of both teams move the project after a confirm', async () => {
    await render(project());
    bed.http
      .expectOne('/api/v1/teams')
      .flush([
        team(),
        team({ id: 8, name: 'Apps' }),
        team({ id: 9, name: 'Other', owner: teamUser(5, 'eve') }),
      ]);
    await fixture.whenStable();
    expect(el('kn-project-team-name')?.querySelector('a')?.getAttribute('href')).toBe('/teams/4');
    expect(el('kn-project-team-velocity')).toBeTruthy();
    const internals = fixture.componentInstance as unknown as {
      targets(): number[];
      target: { set(v: number): void };
    };
    expect(internals.targets()).toEqual([8]);
    internals.target.set(8);
    await fixture.whenStable();
    el('kn-project-team-change-button')!.click();
    expect((bed.confirm.mock.calls[0][1] as { label: string }).label).toBe(
      'project.team.confirmTitle',
    );
    const change = bed.http.expectOne('/api/v1/projects/3/team');
    expect(change.request.method).toBe('PUT');
    expect(change.request.body).toEqual({ teamId: 8 });
    change.flush(team({ id: 8, name: 'Apps' }));
    bed.http.expectOne('/api/v1/projects/3').flush(project({ team: { id: 8, name: 'Apps' } }));
    await fixture.whenStable();
    expect(TestBed.inject(ProjectContext).project()?.team.name).toBe('Apps');
    expect(el('kn-project-team-name')?.textContent).toContain('Apps');
    expect(bed.notify).toHaveBeenCalledWith('project.team.changed', { appearance: 'positive' });
  });

  it('reports a refused change', async () => {
    await render(project());
    bed.http.expectOne('/api/v1/teams').flush([team(), team({ id: 8, name: 'Apps' })]);
    const internals = fixture.componentInstance as unknown as { target: { set(v: number): void } };
    internals.target.set(8);
    await fixture.whenStable();
    el('kn-project-team-change-button')!.click();
    bed.http
      .expectOne('/api/v1/projects/3/team')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    expect(bed.notify).toHaveBeenCalledWith('errors.UNKNOWN', {
      appearance: 'negative',
      label: 'project.team.failed',
    });
  });

  it('says when the owner has no other team', async () => {
    await render(project());
    bed.http.expectOne('/api/v1/teams').flush([team()]);
    await fixture.whenStable();
    expect(el('kn-project-team-no-target')).toBeTruthy();
  });

  it('says the team has no closed sprint yet instead of hiding the velocity', async () => {
    await render(project(), 1, team({ velocity: null }));
    bed.http.expectOne('/api/v1/teams').flush([team()]);
    await fixture.whenStable();
    expect(el('kn-project-team-velocity')?.textContent).toContain('teams.editor.noVelocity');
  });

  it('only shows the team to someone who does not own it', async () => {
    await render(project({ owned: false, myRoles: ['PRODUCT_OWNER'] }), 6);
    await fixture.whenStable();
    expect(el('kn-project-team-name')?.querySelector('a')).toBeNull();
    expect(el('kn-project-team-select')).toBeNull();
    expect(el('kn-project-team-no-target')).toBeNull();
  });

  it('shows a Scrum Master who does not own the team a link but no change control', async () => {
    await render(
      project({ owned: false, myRoles: ['SCRUM_MASTER'] }),
      2,
      team({
        members: [
          teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
          teamMember(teamUser(2, 'bob'), 'SCRUM_MASTER'),
        ],
      }),
    );
    await fixture.whenStable();
    expect(el('kn-project-team-name')?.querySelector('a')?.getAttribute('href')).toBe('/teams/4');
    expect(el('kn-project-team-select')).toBeNull();
    expect(el('kn-project-team-change-button')).toBeNull();
    bed.http.expectNone('/api/v1/teams');
  });

  it('offers no target team the project owner does not own', async () => {
    await render(project());
    bed.http
      .expectOne('/api/v1/teams')
      .flush([
        team(),
        team({ id: 8, name: 'Theirs', owner: teamUser(5, 'eve') }),
        team({ id: 9, name: 'Also theirs', owner: teamUser(6, 'sam') }),
      ]);
    await fixture.whenStable();
    expect(el('kn-project-team-select')).toBeNull();
    expect(el('kn-project-team-no-target')).toBeTruthy();
  });
});
