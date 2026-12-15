// SPDX-License-Identifier: AGPL-3.0-only
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDialogService, TuiLoader, TuiNotificationService } from '@taiga-ui/core';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { defaultIfEmpty, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { PortfolioApi } from '../../../core/portfolio/portfolio-api';
import {
  PORTFOLIO_ROLES,
  Portfolio,
  PortfolioMember,
  PortfolioRole,
} from '../../../model/portfolio';
import { userName } from '../../../model/user';
import { Invitations } from '../../../shared/invitations/invitations';
import { MembersTable } from '../../../shared/members-table/members-table';

type Load = 'loading' | 'ready' | 'failed';

/**
 * The members of a portfolio and their roles. Business owners change a role, remove a member and
 * invite by e-mail; each change is saved at once. The last business owner stays (server rule).
 */
@Component({
  imports: [Invitations, MembersTable, TranslocoPipe, TuiBlockStatus, TuiButton, TuiLoader],
  selector: 'kn-portfolio-members',
  templateUrl: './portfolio-members.html',
  styleUrl: './portfolio-members.scss',
})
export class PortfolioMembers implements OnInit {
  private readonly api = inject(PortfolioApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly auth = inject(Auth);

  readonly portfolio = input.required<Portfolio>();
  readonly canManage = input(false);
  /** The signed-in user's new role after they changed or removed themselves; null when they left. */
  readonly ownRoleChange = output<PortfolioRole | null>();

  protected readonly roles = PORTFOLIO_ROLES;
  protected readonly state = signal<Load>('loading');
  protected readonly members = signal<PortfolioMember[]>([]);
  protected readonly busy = signal(false);
  protected readonly revision = signal(0);
  protected readonly lastOwnerId = computed(() => {
    const owners = this.members().filter((member) => member.role === 'BUSINESS_OWNER');
    return owners.length === 1 ? owners[0].user.id : null;
  });
  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly roleLabel = computed(() => {
    this.translation();
    return (role: PortfolioRole): string => this.transloco.translate(`portfolios.roles.${role}`);
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.api.members(this.portfolio().id).subscribe({
      next: (members) => {
        this.members.set(sortMembers(members));
        this.state.set('ready');
      },
      error: () => this.state.set('failed'),
    });
  }

  /** A refused change bumps the revision, which re-renders the rows with the saved roles. */
  // A business owner who makes themselves stakeholder loses the management of the portfolio, so
  // they confirm first; cancelling bumps the revision too.
  protected changeRole(member: PortfolioMember, role: PortfolioRole): void {
    if (!this.isMe(member) || member.role !== 'BUSINESS_OWNER' || role !== 'STAKEHOLDER') {
      this.saveRole(member, role);
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'portfolios.members.stepDownTitle',
      'portfolios.members.stepDownConfirm',
      { portfolio: this.portfolio().fkey },
      'portfolios.members.stepDown',
      'primary-destructive',
    )
      .pipe(defaultIfEmpty(false))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.saveRole(member, role);
        } else {
          this.revision.update((value) => value + 1);
        }
      });
  }

  private saveRole(member: PortfolioMember, role: PortfolioRole): void {
    this.busy.set(true);
    this.api.setMember(this.portfolio().id, member.user.id, role).subscribe({
      next: (members) => {
        this.busy.set(false);
        this.members.set(sortMembers(members));
        if (this.isMe(member)) {
          this.ownRoleChange.emit(role);
        }
        this.notify(
          this.transloco.translate('portfolios.members.roleUpdated', {
            name: userName(member.user),
            role: this.roleLabel()(role),
          }),
        );
      },
      error: (error: unknown) => {
        this.revision.update((value) => value + 1);
        this.fail(error);
      },
    });
  }

  protected remove(member: PortfolioMember): void {
    const params = { name: userName(member.user), portfolio: this.portfolio().fkey };
    confirmAction(
      this.dialogs,
      this.transloco,
      'portfolios.members.removeTitle',
      'portfolios.members.removeConfirm',
      params,
      'portfolios.members.remove',
      'primary-destructive',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.api.removeMember(this.portfolio().id, member.user.id);
        }),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.members.update((members) =>
            members.filter((item) => item.user.id !== member.user.id),
          );
          this.notify(this.transloco.translate('portfolios.members.removed', params));
          if (this.isMe(member)) {
            this.ownRoleChange.emit(null);
          }
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  private isMe(member: PortfolioMember): boolean {
    return member.user.id === this.auth.me()?.id;
  }

  private notify(message: string): void {
    this.notifications.open(message, { appearance: 'positive' }).subscribe();
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), {
        appearance: 'negative',
        label: this.transloco.translate('portfolios.members.failed'),
      })
      .subscribe();
  }
}

function sortMembers(members: readonly PortfolioMember[]): PortfolioMember[] {
  return [...members].sort((a, b) => userName(a.user).localeCompare(userName(b.user)));
}
