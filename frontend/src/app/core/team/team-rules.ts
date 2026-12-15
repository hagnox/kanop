// SPDX-License-Identifier: AGPL-3.0-only
import { Team, TeamMember } from '../../model/team';
import { User } from '../../model/user';

export interface TeamViewer {
  id: number | null;
  admin: boolean;
}

export function teamViewer(user: Pick<User, 'id' | 'admin'> | null | undefined): TeamViewer {
  return { id: user?.id ?? null, admin: user?.admin ?? false };
}

/** What the viewer may do on a team; mirrors the backend `TeamSecurity` (the backend decides). */
export interface TeamAccess {
  /** Rename, describe, add members, change roles, remove members: owner, Scrum Master or admin. */
  manage: boolean;
  /** Delete the team: owner or admin. */
  delete: boolean;
  /** Give the team to another user: admin only. */
  changeOwner: boolean;
  /** Leave the team: any member but the owner. */
  leave: boolean;
}

export function isTeamOwner(team: Team, userId: number | null): boolean {
  return userId !== null && team.owner.id === userId;
}

export function teamMemberOf(team: Team, userId: number | null): TeamMember | null {
  return team.members.find((member) => member.user.id === userId) ?? null;
}

export function teamAccess(team: Team, viewer: TeamViewer): TeamAccess {
  const owner = isTeamOwner(team, viewer.id);
  const row = teamMemberOf(team, viewer.id);
  return {
    manage: viewer.admin || owner || row?.role === 'SCRUM_MASTER',
    delete: viewer.admin || owner,
    changeOwner: viewer.admin,
    leave: !owner && row !== null,
  };
}

/** Teams a new or moved project may use: those the viewer owns, every team for an administrator. */
export function projectTeams(teams: readonly Team[], viewer: TeamViewer): Team[] {
  return teams.filter((team) => viewer.admin || isTeamOwner(team, viewer.id));
}
