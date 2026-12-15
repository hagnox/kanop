// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from '../../model/project';
import { Team, TeamMember, TeamRole } from '../../model/team';

export const teamUser = (id: number, username: string): UserSummary => ({
  id,
  username,
  firstName: username.charAt(0).toUpperCase() + username.slice(1),
  lastName: 'Doe',
});

export const teamMember = (
  user: UserSummary,
  role: TeamRole = 'TEAM_MEMBER',
  source: string | null = null,
): TeamMember => ({ user, role, source });

/** Team "Core" owned by alice (id 1, Scrum Master row) with bob (id 2) as team member. */
export const team = (patch: Partial<Team> = {}): Team => {
  const alice = teamUser(1, 'alice');
  return {
    id: 4,
    name: 'Core',
    description: 'Core team',
    owner: alice,
    velocity: 12.5,
    projects: [{ id: 3, pkey: 'KAN', name: 'Kanop', archived: false }],
    members: [teamMember(alice, 'SCRUM_MASTER'), teamMember(teamUser(2, 'bob'))],
    ...patch,
  };
};
