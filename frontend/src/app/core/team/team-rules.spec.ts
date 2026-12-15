// SPDX-License-Identifier: AGPL-3.0-only
import { teamAccess } from './team-rules';
import { team, teamMember, teamUser } from './testing';

describe('teamAccess', () => {
  it('lets the owner manage, delete but not leave nor change the owner', () => {
    expect(teamAccess(team(), { id: 1, admin: false })).toEqual({
      manage: true,
      delete: true,
      changeOwner: false,
      leave: false,
    });
  });

  it('lets a Scrum Master manage and leave, not delete', () => {
    const value = team({
      members: [
        teamMember(teamUser(1, 'alice'), 'SCRUM_MASTER'),
        teamMember(teamUser(5, 'sam'), 'SCRUM_MASTER'),
      ],
    });
    expect(teamAccess(value, { id: 5, admin: false })).toEqual({
      manage: true,
      delete: false,
      changeOwner: false,
      leave: true,
    });
  });

  it('lets a team member only leave', () => {
    expect(teamAccess(team(), { id: 2, admin: false })).toEqual({
      manage: false,
      delete: false,
      changeOwner: false,
      leave: true,
    });
  });

  it('lets an administrator outside the team do everything but leave', () => {
    expect(teamAccess(team(), { id: 9, admin: true })).toEqual({
      manage: true,
      delete: true,
      changeOwner: true,
      leave: false,
    });
  });
});
