// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import {
  TuiButton,
  TuiCheckbox,
  TuiDialogService,
  TuiDropdown,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { TeamApi } from '../../../core/team/team-api';
import { TeamAccess, isTeamOwner } from '../../../core/team/team-rules';
import { UserSummary } from '../../../model/project';
import { TEAM_ROLES, Team, TeamMember, TeamRole } from '../../../model/team';
import { userLabel, userName } from '../../../model/user';
import { Invitations } from '../../../shared/invitations/invitations';
import { MemberCell } from '../../../shared/member-cell/member-cell';
import { UserSearch } from '../../../shared/user-search/user-search';

/**
 * Members of a team (legacy team manager table): add with a role, Scrum Master switch per row,
 * remove, leave. Each change is saved at once and the updated team is emitted.
 */
@Component({
  imports: [
    FormsModule,
    Invitations,
    MemberCell,
    TranslocoPipe,
    TuiButton,
    TuiCardLarge,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHeader,
    TuiLabel,
    TuiSelect,
    TuiTable,
    TuiTextfield,
    TuiTitle,
    UserSearch,
  ],
  selector: 'kn-team-members',
  styleUrl: './team-members.scss',
  templateUrl: './team-members.html',
})
export class TeamMembers {
  private readonly api = inject(TeamApi);
  private readonly auth = inject(Auth);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly team = input.required<Team>();
  readonly access = input.required<TeamAccess>();
  readonly changed = output<Team>();
  readonly left = output<void>();

  protected readonly roles = TEAM_ROLES;
  protected readonly invitationRoles = ['TEAM_MEMBER', 'SCRUM_MASTER'];
  protected readonly newRole = signal<TeamRole>('TEAM_MEMBER');
  protected readonly selectedUser = signal<UserSummary | null>(null);
  protected readonly busy = signal(false);

  protected readonly memberIds = computed(() =>
    this.team().members.map((member) => member.user.id),
  );
  protected readonly hasActions = computed(() =>
    this.team().members.some((member) => this.canRemove(member) || this.canLeave(member)),
  );
  protected readonly columns = computed(() =>
    this.hasActions() ? ['user', 'scrumMaster', 'actions'] : ['user', 'scrumMaster'],
  );
  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly roleLabel = computed(() => {
    this.translation();
    return (role: TeamRole): string => this.transloco.translate(`roles.${role}`);
  });
  protected readonly label = userLabel;
  protected readonly isTeamOwner = isTeamOwner;

  private isSelf(member: TeamMember): boolean {
    return member.user.id === this.auth.me()?.id;
  }

  /** The owner always counts as Scrum Master; rows of a mapping change through the mapping only. */
  protected canChangeRole(member: TeamMember): boolean {
    return this.access().manage && !isTeamOwner(this.team(), member.user.id) && !member.source;
  }

  protected canRemove(member: TeamMember): boolean {
    return (
      this.access().manage && !isTeamOwner(this.team(), member.user.id) && !this.isSelf(member)
    );
  }

  protected canLeave(member: TeamMember): boolean {
    return this.isSelf(member) && this.access().leave;
  }

  protected add(): void {
    const user = this.selectedUser();
    if (!user || this.busy()) {
      return;
    }
    this.setRole(user, this.newRole(), () => this.selectedUser.set(null));
  }

  /** Rows are tracked by object: a refused change re-renders them with the saved roles. */
  protected toggleScrumMaster(member: TeamMember, scrumMaster: boolean): void {
    this.setRole(member.user, scrumMaster ? 'SCRUM_MASTER' : 'TEAM_MEMBER', undefined, () => {
      const team = this.team();
      this.changed.emit({ ...team, members: team.members.map((row) => ({ ...row })) });
    });
  }

  protected remove(member: TeamMember): void {
    const team = this.team();
    confirmAction(
      this.dialogs,
      this.transloco,
      'teams.members.removeTitle',
      'teams.members.removeConfirm',
      { name: userName(member.user), team: team.name, count: String(team.projects.length) },
      'teams.members.remove',
      'primary-destructive',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.api.removeMember(team.id, member.user.id);
        }),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.changed.emit({
            ...team,
            members: team.members.filter((item) => item.user.id !== member.user.id),
          });
          this.notify(
            this.transloco.translate('teams.members.removed', {
              name: userName(member.user),
              team: team.name,
            }),
            'positive',
          );
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected leave(): void {
    const team = this.team();
    const me = this.auth.me()?.id;
    if (me === undefined) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'teams.members.leaveTitle',
      'teams.members.leaveConfirm',
      { team: team.name, count: String(team.projects.length) },
      'teams.members.leave',
      'primary-destructive',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.api.removeMember(team.id, me);
        }),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notify(
            this.transloco.translate('teams.members.leftTeam', { team: team.name }),
            'positive',
          );
          this.left.emit();
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  private setRole(
    user: UserSummary,
    role: TeamRole,
    done?: () => void,
    refused?: () => void,
  ): void {
    const team = this.team();
    this.busy.set(true);
    this.api.setMemberRole(team.id, user.id, role).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.changed.emit(result);
        done?.();
        this.notify(
          this.transloco.translate('teams.members.roleUpdated', {
            name: userName(user),
            role: this.transloco.translate(`roles.${role}`),
            team: team.name,
          }),
          'positive',
        );
      },
      error: (error: unknown) => {
        refused?.();
        this.fail(error);
      },
    });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
  }

  private notify(text: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(text, { appearance }).subscribe();
  }
}
