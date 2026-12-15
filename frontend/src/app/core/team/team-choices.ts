// SPDX-License-Identifier: AGPL-3.0-only
import { computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Auth } from '../auth/auth';
import { TeamApi } from './team-api';
import { projectTeams, teamViewer } from './team-rules';
import { Team } from '../../model/team';

/** Team of a new project: an existing team id, or a new team named after the project. */
export type TeamChoice = number | 'new';

/**
 * The teams a new project may go to: a new one, or one the user owns (an administrator may use any team).
 * Call from an injection context. Without the list the choice still offers a new team, which is always allowed.
 */
export function injectTeamChoices() {
  const transloco = inject(TranslocoService);
  const auth = inject(Auth);
  const teams = signal<Team[]>([]);
  inject(TeamApi)
    .list()
    .subscribe({
      next: (list) => teams.set(projectTeams(list, teamViewer(auth.me()))),
      error: () => teams.set([]),
    });
  return {
    choices: computed<TeamChoice[]>(() => ['new', ...teams().map((team) => team.id)]),
    label: computed(() => {
      const names = new Map(teams().map((team) => [team.id, team.name]));
      return (choice: TeamChoice): string =>
        choice === 'new'
          ? transloco.translate('projects.create.newTeam')
          : (names.get(choice) ?? '');
    }),
    team: (choice: TeamChoice): Team | null =>
      choice === 'new' ? null : (teams().find((team) => team.id === choice) ?? null),
  };
}
