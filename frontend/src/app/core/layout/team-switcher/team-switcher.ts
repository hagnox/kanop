// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiDataList, TuiDropdown, TuiHint, TuiLoader } from '@taiga-ui/core';
import { TuiChevron } from '@taiga-ui/kit';
import { Team } from '../../../model/team';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { PopupLabel } from '../../../shared/popup-label/popup-label';
import { TeamApi } from '../../team/team-api';

/** "Teams" menu of the top bar: the teams the user manages, then the teams page. */
@Component({
  imports: [
    AppTheme,
    PopupLabel,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiLoader,
  ],
  selector: 'kn-team-switcher',
  styleUrl: './team-switcher.scss',
  templateUrl: './team-switcher.html',
})
export class TeamSwitcher {
  private readonly api = inject(TeamApi);
  private readonly router = inject(Router);

  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly teams = signal<Team[] | null>(null);

  protected toggle(open: boolean): void {
    this.open.set(open);
    if (open) {
      this.load();
    }
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list().subscribe({
      next: (teams) => {
        this.teams.set(teams);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected choose(team: Team): void {
    this.open.set(false);
    void this.router.navigate(['/teams', team.id]);
  }
}
