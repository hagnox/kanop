// SPDX-License-Identifier: AGPL-3.0-only
import { flushInvitations } from '../../../core/invitation/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { Auth } from '../../../core/auth/auth';
import { TeamAccess, teamAccess } from '../../../core/team/team-rules';
import { team, teamMember, teamUser } from '../../../core/team/testing';
import { Team } from '../../../model/team';
import { TeamMembers } from './team-members';

describe('TeamMembers', () => {
  let fixture: ComponentFixture<TeamMembers>;
  let bed: AdminTestBed;
  let changed: Team[];
  let left: number;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const checkbox = (username: string) =>
    el(`kn-team-members-sm-checkbox-${username}`) as HTMLInputElement;

  async function render(meId: number, value: Team = team(), access?: TeamAccess) {
    bed = await configureAdminTest(TeamMembers);
    TestBed.inject(Auth).me.set({
      id: meId,
      username: 'u' + meId,
      email: 'u@x.io',
      firstName: 'U',
      lastName: 'X',
      admin: false,
    });
    fixture = TestBed.createComponent(TeamMembers);
    fixture.componentRef.setInput('team', value);
    fixture.componentRef.setInput(
      'access',
      access ?? teamAccess(value, { id: meId, admin: false }),
    );
    changed = [];
    left = 0;
    fixture.componentInstance.changed.subscribe((result) => changed.push(result));
    fixture.componentInstance.left.subscribe(() => left++);
    await fixture.whenStable();
  }

  afterEach(() => {
    flushInvitations(bed.http);
    bed.http.verify();
  });

  it('lists the members with the owner marked and a Scrum Master switch per row', async () => {
    await render(1);
    expect(el('kn-team-members-count')?.textContent).toContain('teams.members.title');
    expect(el('kn-team-members-row-alice')?.textContent).toContain('teams.members.ownerBadge');
    expect(el('kn-team-members-table')?.classList).toContain('kn-stacked-table');
    expect(checkbox('alice').closest('td')?.getAttribute('data-label')).toBe('roles.SCRUM_MASTER');
    expect(checkbox('alice').checked).toBe(true);
    expect(checkbox('alice').disabled).toBe(true);
    expect(checkbox('bob').checked).toBe(false);
    expect(checkbox('bob').disabled).toBe(false);
    expect(el('kn-team-members-remove-button-bob')).toBeTruthy();
    expect(el('kn-team-members-remove-button-alice')).toBeNull();
    expect(el('kn-team-members-leave-button')).toBeNull();
    expect(el('kn-team-members-add-form')).toBeTruthy();
  });

  it('makes a member Scrum Master and emits the updated team', async () => {
    await render(1);
    checkbox('bob').click();
    const req = bed.http.expectOne('/api/v1/teams/4/members/2');
    expect(req.request.body).toEqual({ role: 'SCRUM_MASTER' });
    const updated = team({
      members: [
        teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
        teamMember(teamUser(2, 'bob'), 'SCRUM_MASTER'),
      ],
    });
    req.flush(updated);
    expect(changed).toEqual([updated]);
    expect(bed.notify).toHaveBeenCalledWith('teams.members.roleUpdated', {
      appearance: 'positive',
    });
  });

  it('re-renders the saved roles when the change is refused', async () => {
    await render(1);
    checkbox('bob').click();
    bed.http
      .expectOne('/api/v1/teams/4/members/2')
      .flush({ code: 'MANAGED_BY_MAPPING' }, { status: 409, statusText: 'Conflict' });
    expect(changed.length).toBe(1);
    expect(changed[0]).toEqual(team());
    expect(changed[0].members[1]).not.toBe(team().members[1]);
    expect(bed.notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
  });

  it('adds the picked user with the chosen role', async () => {
    await render(1);
    const internals = fixture.componentInstance as unknown as {
      selectedUser: { set(v: unknown): void; (): unknown };
      newRole: { set(v: string): void };
      add(): void;
    };
    internals.selectedUser.set(teamUser(7, 'carol'));
    internals.newRole.set('SCRUM_MASTER');
    internals.add();
    const req = bed.http.expectOne('/api/v1/teams/4/members/7');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ role: 'SCRUM_MASTER' });
    req.flush(team());
    expect(internals.selectedUser()).toBeNull();
    expect(changed.length).toBe(1);
  });

  it('removes a member after a destructive confirm naming every project of the team', async () => {
    await render(1);
    el('kn-team-members-remove-button-bob')!.click();
    const options = bed.confirm.mock.calls[0][1] as {
      label: string;
      data: { content: string; appearance: string };
    };
    expect(options.label).toBe('teams.members.removeTitle');
    expect(options.data.content).toBe('teams.members.removeConfirm');
    expect(options.data.appearance).toBe('primary-destructive');
    const req = bed.http.expectOne('/api/v1/teams/4/members/2');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(changed[0].members.map((member) => member.user.username)).toEqual(['alice']);
  });

  // A plain team member gets 403 on GET /teams/{id}: only owners, Scrum Masters and admins reach
  // this table, so the reachable "leave" case is a Scrum Master who does not own the team.
  it('lets a Scrum Master who is not the owner manage the others and leave', async () => {
    const sam = teamUser(3, 'sam');
    await render(
      3,
      team({
        members: [
          teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
          teamMember(teamUser(2, 'bob')),
          teamMember(sam, 'SCRUM_MASTER'),
        ],
      }),
    );
    expect(el('kn-team-members-add-form')).toBeTruthy();
    expect(checkbox('alice').disabled).toBe(true);
    expect(checkbox('bob').disabled).toBe(false);
    expect(el('kn-team-members-remove-button-alice')).toBeNull();
    expect(el('kn-team-members-remove-button-bob')).toBeTruthy();
    expect(el('kn-team-members-remove-button-sam')).toBeNull();
    el('kn-team-members-leave-button')!.click();
    const options = bed.confirm.mock.calls[0][1] as {
      label: string;
      data: { content: string; appearance: string };
    };
    expect(options.label).toBe('teams.members.leaveTitle');
    expect(options.data.content).toBe('teams.members.leaveConfirm');
    expect(options.data.appearance).toBe('primary-destructive');
    bed.http
      .expectOne(`/api/v1/teams/4/members/${sam.id}`)
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(left).toBe(1);
  });

  it('disables the controls of rows managed by a mapping', async () => {
    await render(
      1,
      team({
        members: [
          teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
          teamMember(teamUser(2, 'bob'), 'TEAM_MEMBER', 'ldap'),
        ],
      }),
    );
    expect(el('kn-team-members-managed-badge')).toBeTruthy();
    expect(checkbox('bob').disabled).toBe(true);
    expect((el('kn-team-members-remove-button-bob') as HTMLButtonElement).disabled).toBe(true);
  });
});
