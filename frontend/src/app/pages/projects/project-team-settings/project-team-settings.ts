// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiLabel,
  TuiLink,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { ProjectApi } from '../../../core/project/project-api';
import { ProjectContext } from '../../../core/project/project-context';
import { TeamApi } from '../../../core/team/team-api';
import { projectTeams, teamAccess, teamViewer } from '../../../core/team/team-rules';
import { Team } from '../../../model/team';
import { userLabel } from '../../../model/user';
import { TeamVelocity } from '../../../shared/team-velocity/team-velocity';

/**
 * Team card of the project settings: the project's team, and moving the project to another team,
 * allowed to the owner of both teams (or an administrator) while the project is writable.
 */
@Component({
  imports: [
    FormsModule,
    RouterLink,
    TeamVelocity,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiLabel,
    TuiLink,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-project-team-settings',
  styleUrl: './project-team-settings.scss',
  templateUrl: './project-team-settings.html',
})
export class ProjectTeamSettings {
  private readonly teamApi = inject(TeamApi);
  private readonly projectApi = inject(ProjectApi);
  private readonly auth = inject(Auth);
  private readonly context = inject(ProjectContext);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();

  protected readonly team = signal<Team | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  private readonly ownedTeams = signal<Team[]>([]);
  protected readonly target = signal<number | null>(null);
  protected readonly label = userLabel;

  private readonly admin = computed(() => this.auth.me()?.admin ?? false);
  protected readonly canChange = computed(
    () => this.context.canWrite() && (this.admin() || (this.context.project()?.owned ?? false)),
  );
  /** The Teams page opens a team for its owner, its Scrum Masters and administrators only. */
  protected readonly canOpenTeam = computed(() => {
    const team = this.team();
    return !!team && teamAccess(team, teamViewer(this.auth.me())).manage;
  });
  protected readonly targets = computed(() =>
    this.ownedTeams()
      .filter((team) => team.id !== this.team()?.id)
      .map((team) => team.id),
  );
  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly targetLabel = computed(() => {
    this.translation();
    const names = new Map(this.ownedTeams().map((team) => [team.id, team.name]));
    return (id: number): string => names.get(id) ?? '';
  });

  constructor() {
    effect(() => {
      const id = this.projectId();
      untracked(() => this.load(id));
    });
    effect(() => {
      if (this.canChange()) {
        untracked(() => this.loadOwnedTeams());
      }
    });
  }

  protected load(id = this.projectId()): void {
    this.failed.set(false);
    this.teamApi.ofProject(id).subscribe({
      next: (team) => this.team.set(team),
      error: () => this.failed.set(true),
    });
  }

  protected change(): void {
    const team = this.team();
    const target = this.ownedTeams().find((item) => item.id === this.target());
    const project = this.context.project();
    if (!team || !target || !project || this.busy()) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'project.team.confirmTitle',
      'project.team.confirm',
      { project: project.pkey, from: team.name, team: target.name },
      'project.team.change',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.teamApi.changeProjectTeam(project.id, target.id);
        }),
        // Roles and ownership follow the new team: reload the project for the whole window.
        switchMap((result) => {
          this.team.set(result);
          return this.projectApi.get(project.id);
        }),
      )
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.target.set(null);
          this.context.set(updated);
          this.notifications
            .open(
              this.transloco.translate('project.team.changed', {
                project: project.pkey,
                team: target.name,
              }),
              { appearance: 'positive' },
            )
            .subscribe();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), {
              appearance: 'negative',
              label: this.transloco.translate('project.team.failed'),
            })
            .subscribe();
        },
      });
  }

  private loadOwnedTeams(): void {
    this.teamApi.list().subscribe({
      next: (teams) => this.ownedTeams.set(projectTeams(teams, teamViewer(this.auth.me()))),
      error: () => this.ownedTeams.set([]),
    });
  }
}
