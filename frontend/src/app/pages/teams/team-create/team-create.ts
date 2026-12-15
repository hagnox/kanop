// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTitle } from '@taiga-ui/core';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { HasUnsavedChanges } from '../../../core/routing/unsaved-changes-guard';
import { Team } from '../../../model/team';
import { TeamDirectory } from '../team-directory';
import { TeamForm } from '../team-form/team-form';

/** Right side of the Teams page when no team is selected: creates a team (legacy team manager). */
@Component({
  imports: [TeamForm, TranslocoPipe, TuiCardLarge, TuiHeader, TuiTitle],
  selector: 'kn-team-create',
  styleUrl: './team-create.scss',
  templateUrl: './team-create.html',
})
export class TeamCreate implements HasUnsavedChanges {
  private readonly directory = inject(TeamDirectory);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly form = viewChild.required(TeamForm);

  hasUnsavedChanges(): boolean {
    return this.form().hasUnsavedChanges();
  }

  protected created(team: Team): void {
    this.directory.upsert(team);
    void this.router.navigate([team.id], { relativeTo: this.route });
  }
}
