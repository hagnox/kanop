// SPDX-License-Identifier: AGPL-3.0-only
import { flushInvitations } from '../../../core/invitation/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { Auth } from '../../../core/auth/auth';
import { team, teamMember, teamUser } from '../../../core/team/testing';
import { Team } from '../../../model/team';
import { TeamDirectory } from '../team-directory';
import { TeamEditor } from './team-editor';

describe('TeamEditor', () => {
  let fixture: ComponentFixture<TeamEditor>;
  let bed: AdminTestBed;
  const route = { paramMap: of(convertToParamMap({ teamId: '4' })) };
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function open(as: { id: number; admin?: boolean }, value: Team | null = team()) {
    bed = await configureAdminTest(TeamEditor, [
      provideRouter([]),
      TeamDirectory,
      { provide: ActivatedRoute, useValue: route },
    ]);
    TestBed.inject(Auth).me.set({
      id: as.id,
      username: 'u' + as.id,
      email: 'u@x.io',
      firstName: 'U',
      lastName: 'X',
      admin: as.admin ?? false,
    });
    fixture = TestBed.createComponent(TeamEditor);
    await fixture.whenStable();
    if (value) {
      bed.http.expectOne('/api/v1/teams/4').flush(value);
      await fixture.whenStable();
    }
  }

  afterEach(() => {
    flushInvitations(bed.http);
    bed.http.verify();
  });

  it('shows the owner, the velocity and the projects, and the form for a manager', async () => {
    await open({ id: 1 });
    expect(el('kn-team-editor-name')?.textContent).toContain('Core');
    expect(el('kn-team-editor-owner')?.textContent).toContain('Alice Doe (alice)');
    expect(el('kn-team-editor-velocity')?.textContent).toContain('teams.editor.velocityValue');
    expect(el('kn-team-editor-project-KAN')?.getAttribute('href')).toBe('/projects/KAN');
    expect(el('kn-team-form')).toBeTruthy();
    expect(el('kn-team-members')).toBeTruthy();
    expect(el('kn-team-editor-owner-card')).toBeNull();
    expect(
      TestBed.inject(TeamDirectory)
        .teams()
        .map((item) => item.id),
    ).toEqual([4]);
  });

  it('says when no sprint is closed yet and when no project uses the team', async () => {
    await open({ id: 1 }, team({ velocity: null, projects: [] }));
    expect(el('kn-team-editor-velocity')?.textContent).toContain('teams.editor.noVelocity');
    expect(el('kn-team-editor-no-project')).toBeTruthy();
  });

  it('shows the not found state when the team cannot be managed', async () => {
    await open({ id: 2 }, null);
    bed.http
      .expectOne('/api/v1/teams/4')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-team-editor-not-found')).toBeTruthy();
  });

  it('shows other failures with a retry', async () => {
    await open({ id: 1 }, null);
    bed.http
      .expectOne('/api/v1/teams/4')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    el('kn-team-editor-retry-button')!.click();
    bed.http.expectOne('/api/v1/teams/4').flush(team());
    await fixture.whenStable();
    expect(el('kn-team-editor')).toBeTruthy();
  });

  it('refuses deletion while the team has projects', async () => {
    await open({ id: 1 });
    expect(el('kn-team-editor-delete-hint')?.textContent).toContain('teams.delete.hasProjects');
    expect((el('kn-team-editor-delete-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('deletes a team without projects after a destructive confirm and goes back', async () => {
    await open({ id: 1 }, team({ projects: [] }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el('kn-team-editor-delete-button')!.click();
    const options = bed.confirm.mock.calls[0][1] as {
      label: string;
      data: { appearance: string };
    };
    expect(options.label).toBe('teams.delete.title');
    expect(options.data.appearance).toBe('primary-destructive');
    const req = bed.http.expectOne('/api/v1/teams/4');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(TestBed.inject(TeamDirectory).teams()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith(['..'], { relativeTo: route });
  });

  it('reports a deletion refused by the backend (TEAM_HAS_PROJECTS)', async () => {
    await open({ id: 1 }, team({ projects: [] }));
    el('kn-team-editor-delete-button')!.click();
    bed.http
      .expectOne('/api/v1/teams/4')
      .flush({ code: 'TEAM_HAS_PROJECTS' }, { status: 409, statusText: 'Conflict' });
    expect(bed.notify).toHaveBeenLastCalledWith('errors.UNKNOWN', { appearance: 'negative' });
  });

  it('hides deletion from a Scrum Master who does not own the team', async () => {
    await open(
      { id: 2 },
      team({
        members: [
          teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
          teamMember(teamUser(2, 'bob'), 'SCRUM_MASTER'),
        ],
      }),
    );
    expect(el('kn-team-form')).toBeTruthy();
    expect(el('kn-team-editor-danger-zone')).toBeNull();
  });

  it('lets an administrator change the owner after a confirm', async () => {
    await open({ id: 9, admin: true });
    expect(el('kn-team-editor-owner-card')).toBeTruthy();
    const button = el('kn-team-editor-owner-button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    (fixture.componentInstance as unknown as { newOwner: { set(v: number): void } }).newOwner.set(
      2,
    );
    await fixture.whenStable();
    button.click();
    expect((bed.confirm.mock.calls[0][1] as { label: string }).label).toBe(
      'teams.owner.confirmTitle',
    );
    const req = bed.http.expectOne('/api/v1/teams/4/owner');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ userId: 2 });
    req.flush(team({ owner: teamUser(2, 'bob') }));
    await fixture.whenStable();
    expect(el('kn-team-editor-owner')?.textContent).toContain('(bob)');
    expect(bed.notify).toHaveBeenCalledWith('teams.owner.changed', { appearance: 'positive' });
  });

  it('does not offer members managed by a mapping as owner', async () => {
    await open(
      { id: 9, admin: true },
      team({
        members: [
          teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
          teamMember(teamUser(2, 'bob'), 'TEAM_MEMBER', 'ldap'),
          teamMember(teamUser(3, 'carol')),
        ],
      }),
    );
    const internals = fixture.componentInstance as unknown as { ownerCandidates(): number[] };
    expect(internals.ownerCandidates()).toEqual([1, 3]);
  });

  it('drops the team from the list and goes back when a Scrum Master leaves it', async () => {
    await open(
      { id: 2 },
      team({
        members: [
          teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
          teamMember(teamUser(2, 'bob'), 'SCRUM_MASTER'),
        ],
      }),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el('kn-team-members-leave-button')!.click();
    bed.http
      .expectOne('/api/v1/teams/4/members/2')
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(TestBed.inject(TeamDirectory).teams()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith(['..'], { relativeTo: route });
  });
});
