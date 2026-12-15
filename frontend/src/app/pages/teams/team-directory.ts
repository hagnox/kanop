// SPDX-License-Identifier: AGPL-3.0-only
import { Service, computed, inject, signal } from '@angular/core';
import { apiError } from '../../core/api-error';
import { TeamApi } from '../../core/team/team-api';
import { Team } from '../../model/team';

const byName = (a: Team, b: Team): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/**
 * Teams listed on the Teams page, shared by the list and the selected team. Provided by
 * `TeamsLayout`, so each visit loads a fresh list.
 */
@Service()
export class TeamDirectory {
  private readonly api = inject(TeamApi);

  readonly teams = signal<Team[]>([]);
  readonly loading = signal(false);
  readonly failureCode = signal<string | null>(null);
  readonly empty = computed(() => !this.loading() && !this.failureCode() && !this.teams().length);

  load(): void {
    this.loading.set(true);
    this.failureCode.set(null);
    this.api.list().subscribe({
      next: (teams) => {
        this.teams.set([...teams].sort(byName));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failureCode.set(apiError(error).code);
      },
    });
  }

  /** Adds or replaces a team returned by the API, keeping the list sorted by name. */
  upsert(team: Team): void {
    this.teams.update((teams) =>
      [...teams.filter((item) => item.id !== team.id), team].sort(byName),
    );
  }

  remove(id: number): void {
    this.teams.update((teams) => teams.filter((team) => team.id !== id));
  }
}
