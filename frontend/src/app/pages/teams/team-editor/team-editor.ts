// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiLabel,
  TuiLink,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { Subscription, map, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { HasUnsavedChanges } from '../../../core/routing/unsaved-changes-guard';
import { TeamApi } from '../../../core/team/team-api';
import { teamAccess, teamViewer } from '../../../core/team/team-rules';
import { Team } from '../../../model/team';
import { userLabel, userName } from '../../../model/user';
import { NotFoundState } from '../../../shared/not-found-state/not-found-state';
import { TeamDirectory } from '../team-directory';
import { TeamForm } from '../team-form/team-form';
import { TeamMembers } from '../team-members/team-members';
import { TeamVelocity } from '../../../shared/team-velocity/team-velocity';

/** Selected team of the Teams page: details, owner, velocity, projects, members, deletion. */
@Component({
  imports: [
    FormsModule,
    NotFoundState,
    RouterLink,
    TeamForm,
    TeamMembers,
    TeamVelocity,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHeader,
    TuiHint,
    TuiLabel,
    TuiLink,
    TuiSelect,
    TuiSkeleton,
    TuiTextfield,
    TuiTitle,
  ],
  selector: 'kn-team-editor',
  styleUrl: './team-editor.scss',
  templateUrl: './team-editor.html',
})
export class TeamEditor implements HasUnsavedChanges {
  private readonly api = inject(TeamApi);
  private readonly auth = inject(Auth);
  private readonly directory = inject(TeamDirectory);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly form = viewChild(TeamForm);

  protected readonly team = signal<Team | null>(null);
  protected readonly loading = signal(false);
  protected readonly notFound = signal(false);
  protected readonly failureCode = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly placeholders = [1, 2, 3];

  protected readonly access = computed(() => {
    const team = this.team();
    return team ? teamAccess(team, teamViewer(this.auth.me())) : null;
  });
  protected readonly ownerName = computed(() => {
    const team = this.team();
    return team ? userLabel(team.owner) : '';
  });
  protected readonly hasProjects = computed(() => (this.team()?.projects.length ?? 0) > 0);

  /** A row managed by a mapping cannot become the owner's row (backend MANAGED_BY_MAPPING). */
  protected readonly ownerCandidates = computed(() =>
    (this.team()?.members ?? []).filter((member) => !member.source).map((member) => member.user.id),
  );
  protected readonly newOwner = signal<number | null>(null);
  protected readonly ownerLabel = computed(() => {
    const users = new Map(
      (this.team()?.members ?? []).map((member) => [member.user.id, member.user]),
    );
    return (id: number): string => {
      const user = users.get(id);
      return user ? userLabel(user) : '';
    };
  });

  private loadSubscription: Subscription | null = null;
  private teamId = 0;

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => Number(params.get('teamId'))),
        takeUntilDestroyed(),
      )
      .subscribe((id) => {
        this.teamId = id;
        this.load();
      });
  }

  hasUnsavedChanges(): boolean {
    return this.form()?.hasUnsavedChanges() ?? false;
  }

  protected load(): void {
    this.loadSubscription?.unsubscribe();
    this.team.set(null);
    this.notFound.set(false);
    this.failureCode.set(null);
    this.loading.set(true);
    this.loadSubscription = this.api.get(this.teamId).subscribe({
      next: (team) => {
        this.loading.set(false);
        this.show(team);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        // A plain team member gets 403 and an outsider 404: neither may manage the team.
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403)) {
          this.notFound.set(true);
        } else {
          this.failureCode.set(apiError(error).code);
        }
      },
    });
  }

  protected show(team: Team): void {
    this.team.set(team);
    this.newOwner.set(team.owner.id);
    this.directory.upsert(team);
  }

  protected left(): void {
    this.directory.remove(this.teamId);
    void this.router.navigate(['..'], { relativeTo: this.route });
  }

  protected changeOwner(): void {
    const team = this.team();
    const userId = this.newOwner();
    const user = team?.members.find((member) => member.user.id === userId)?.user;
    if (!team || !user || user.id === team.owner.id || this.busy()) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'teams.owner.confirmTitle',
      'teams.owner.confirm',
      { name: userName(user), team: team.name, count: String(team.projects.length) },
      'teams.owner.change',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.api.changeOwner(team.id, user.id);
        }),
      )
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.show(result);
          this.notify(
            this.transloco.translate('teams.owner.changed', { name: userName(user) }),
            'positive',
          );
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected remove(): void {
    const team = this.team();
    if (!team || this.busy()) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'teams.delete.title',
      'teams.delete.confirm',
      { team: team.name },
      'teams.delete.action',
      'primary-destructive',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.api.delete(team.id);
        }),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notify(
            this.transloco.translate('teams.delete.done', { team: team.name }),
            'positive',
          );
          this.left();
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.newOwner.set(this.team()?.owner.id ?? null);
    this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
  }

  private notify(text: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(text, { appearance }).subscribe();
  }
}
