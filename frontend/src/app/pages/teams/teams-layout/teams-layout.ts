// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiCell, TuiInput, TuiLabel, TuiTitle } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Auth } from '../../../core/auth/auth';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { ClampHint } from '../../../shared/clamp-hint/clamp-hint';
import { TeamDirectory } from '../team-directory';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

/**
 * Profile > Teams, the legacy team manager: the teams the user owns or is Scrum Master of (every
 * team for an administrator) on the left, the selected team or the creation form on the right.
 */
@Component({
  imports: [
    PageHeader,
    ClampHint,
    FormsModule,
    PluralKeyPipe,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiCell,
    TuiInput,
    TuiLabel,
    TuiSkeleton,
    TuiTitle,
  ],
  providers: [TeamDirectory],
  selector: 'kn-teams-layout',
  styleUrl: './teams-layout.scss',
  templateUrl: './teams-layout.html',
})
export class TeamsLayout {
  protected readonly directory = inject(TeamDirectory);
  private readonly auth = inject(Auth);

  protected readonly crumbs = settingsCrumbs('teams');
  protected readonly heading = settingsLabel('teams');
  protected readonly subtitleKey = computed(() =>
    this.auth.me()?.admin ? 'teams.subtitleAdmin' : 'teams.subtitle',
  );

  protected readonly search = signal('');
  protected readonly placeholders = [1, 2, 3];
  protected readonly shown = computed(() => {
    const text = this.search().trim().toLocaleLowerCase();
    const teams = this.directory.teams();
    return text ? teams.filter((team) => team.name.toLocaleLowerCase().includes(text)) : teams;
  });

  constructor() {
    this.directory.load();
  }
}
