// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiChevron, TuiDataListWrapper, TuiSelect, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { EMPTY, Subject, catchError, debounceTime, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { onProjectEvents } from '../../../core/events/live-events';
import { RESET_EVENT } from '../../../core/events/wire';
import { ProjectApi } from '../../../core/project/project-api';
import { ProjectContext } from '../../../core/project/project-context';
import { userLabel, userName } from '../../../model/user';
import { UserSearch } from '../../../shared/user-search/user-search';
import {
  Member,
  ProjectRole,
  RoleSet,
  UserSummary,
  allowedRoleSets,
  projectRolesOf,
  roleSetOf,
  rolesOfSet,
  teamRoleOfSet,
} from '../../../model/project';
import { Invitations } from '../../../shared/invitations/invitations';
import { MemberCell } from '../../../shared/member-cell/member-cell';
import { PageHeader } from '../../../shared/page-header/page-header';

@Component({
  imports: [
    PageHeader,
    FormsModule,
    Invitations,
    MemberCell,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiInput,
    TuiLabel,
    TuiLink,
    TuiNotification,
    TuiSelect,
    TuiSkeleton,
    TuiTable,
    UserSearch,
  ],
  selector: 'kn-project-members',
  styleUrl: './project-members.scss',
  templateUrl: './project-members.html',
})
export class ProjectMembers {
  private readonly api = inject(ProjectApi);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);

  protected readonly members = signal<Member[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly placeholders = [1, 2, 3];
  protected readonly busy = signal(false);
  private readonly shownProjectId = computed(() => this.context.project()?.id ?? null);
  private readonly refreshes = new Subject<number>();

  protected readonly roleSets = computed(() =>
    allowedRoleSets(this.context.project()?.privateProject ?? false),
  );
  protected readonly newRoleSet = signal<RoleSet>('TM');
  /** Scrum Masters and Team Members are invited to the team, from the team page. */
  protected readonly invitationRoles = computed(() =>
    this.context.project()?.privateProject ? ['STAKEHOLDER', 'PRODUCT_OWNER'] : ['PRODUCT_OWNER'],
  );
  protected readonly projectIdValue = computed(() => this.context.project()?.id ?? null);
  protected readonly selectedUser = signal<UserSummary | null>(null);
  protected readonly memberIds = computed(() => this.members().map((member) => member.user.id));
  private readonly meId = computed(() => this.auth.me()?.id ?? null);
  protected readonly teamName = computed(() => this.context.project()?.team.name ?? '');
  protected readonly teamId = computed(() => this.context.project()?.team.id ?? null);
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  protected readonly adminOnArchived = computed(() => this.archived() && this.context.canWrite());
  protected readonly hasActions = computed(() =>
    this.members().some((member) => this.canRemove(member) || this.canLeave(member)),
  );
  protected readonly columns = computed(() => [
    'user',
    'teamRole',
    'projectRoles',
    ...(this.context.canManageMembers() ? ['roles'] : []),
    ...(this.hasActions() ? ['actions'] : []),
  ]);

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly roleSetLabel = computed(() => {
    this.translation();
    return (set: RoleSet): string => this.transloco.translate(`roleSets.${set}`);
  });

  constructor() {
    effect(() => {
      const id = this.shownProjectId();
      if (id !== null) {
        untracked(() => this.load(id));
      }
    });
    // Roles and teams changed elsewhere: the merged list is read again, once per burst (a team
    // change touches every row), and the last answer wins.
    this.refreshes
      .pipe(
        debounceTime(150),
        switchMap((id) => this.api.members(id).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((members) => this.members.set(members));
    onProjectEvents(this.shownProjectId, undefined, (event, id) => {
      if (event.type === RESET_EVENT || event.entity === 'member' || event.entity === 'team') {
        this.refreshes.next(id);
      }
    });
  }

  /** The team owner is PO and SM of every project of the team; their roles cannot change. */
  protected isOwner(member: Member): boolean {
    return member.owner;
  }

  protected projectRoles(member: Member): ProjectRole[] {
    return projectRolesOf(member.roles);
  }

  protected isSelf(member: Member): boolean {
    return member.user.id === this.meId();
  }

  protected isManaged(member: Member): boolean {
    return !!member.source;
  }

  protected canChangeRoles(member: Member): boolean {
    return this.context.canManageMembers() && !this.isOwner(member);
  }

  protected canRemove(member: Member): boolean {
    return this.context.canManageMembers() && !this.isOwner(member) && !this.isSelf(member);
  }

  /** Removing or leaving drops the team row too, so from every project of the team. */
  protected inTeam(userId: number | null): boolean {
    return !!this.members().find((member) => member.user.id === userId)?.teamRole;
  }

  protected canLeave(member: Member): boolean {
    return this.isSelf(member) && this.context.canLeave();
  }

  protected roleSet(member: Member): RoleSet | null {
    return roleSetOf(member.roles);
  }

  protected displayName(user: UserSummary): string {
    return userLabel(user);
  }

  protected add(): void {
    const user = this.selectedUser();
    if (!user || this.busy()) {
      return;
    }
    const set = this.newRoleSet();
    this.update(user, set, () => {
      this.selectedUser.set(null);
      this.notifyRoleUpdated(user, set);
    });
  }

  protected changeRoles(member: Member, set: RoleSet | null): void {
    if (set && set !== this.roleSet(member)) {
      this.update(member.user, set, () => this.notifyRoleUpdated(member.user, set));
    }
  }

  private notifyRoleUpdated(user: UserSummary, set: RoleSet): void {
    const teamRole = teamRoleOfSet(set);
    const updated = this.transloco.translate('project.members.roleUpdated', {
      name: this.displayName(user),
      role: this.transloco.translate(`roleSets.${set}`),
    });
    const teamWide = teamRole
      ? ' ' +
        this.transloco.translate('project.members.teamWide', {
          role: this.transloco.translate(`roles.${teamRole}`),
          team: this.teamName(),
        })
      : '';
    this.notifications.open(updated + teamWide, { appearance: 'positive' }).subscribe();
  }

  protected remove(member: Member): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      member.teamRole ? 'project.members.removeTeamTitle' : 'project.members.removeTitle',
      member.teamRole ? 'project.members.removeTeamConfirm' : 'project.members.removeConfirm',
      {
        name: userName(member.user),
        project: this.pkey(),
        team: this.teamName(),
      },
      member.teamRole ? 'project.members.removeTeam' : 'project.members.remove',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.removeMember(this.projectId(), member.user.id)))
      .subscribe({
        next: () => this.members.update((all) => all.filter((m) => m !== member)),
        error: (error: unknown) => this.fail(error),
      });
  }

  protected leave(): void {
    const me = this.meId();
    if (me === null) {
      return;
    }
    const inTeam = this.inTeam(me);
    confirmAction(
      this.dialogs,
      this.transloco,
      inTeam ? 'project.members.leaveTeamTitle' : 'project.members.leaveTitle',
      inTeam ? 'project.members.leaveTeamConfirm' : 'project.members.leaveConfirm',
      {
        project: this.pkey(),
        team: this.teamName(),
      },
      inTeam ? 'project.members.leaveTeam' : 'project.members.leave',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.removeMember(this.projectId(), me)))
      .subscribe({
        next: () => {
          this.context.clear();
          void this.router.navigate(['/projects']);
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  private pkey(): string {
    return this.context.project()?.pkey ?? '';
  }

  private projectId(): number {
    return this.context.project()?.id ?? 0;
  }

  protected reload(): void {
    const project = this.context.project();
    if (project) {
      this.load(project.id);
    }
  }

  private load(id: number): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.members(id).subscribe({
      next: (members) => {
        this.members.set(members);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failed.set(true);
        this.fail(error);
      },
    });
  }

  private update(user: UserSummary, set: RoleSet, done?: () => void): void {
    this.busy.set(true);
    this.api.setMemberRoles(this.projectId(), user.id, rolesOfSet(set)).subscribe({
      next: (member) => {
        this.busy.set(false);
        this.members.update((all) => {
          const index = all.findIndex((m) => m.user.id === member.user.id);
          return index < 0
            ? [...all, member].sort((a, b) => a.user.username.localeCompare(b.user.username))
            : all.map((m, i) => (i === index ? member : m));
        });
        done?.();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.members.update((all) => [...all]);
        this.fail(error);
      },
    });
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}
