// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  type TuiDialogContext,
  TuiDialogService,
  TuiDropdown,
  TuiLabel,
  TuiLoader,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { DocSpaceApi } from '../../../core/docs/doc-space-api';
import { DOC_SPACE_ROLES, DocSpace, DocSpaceMember, DocSpaceRole } from '../../../model/doc-space';
import { UserSummary } from '../../../model/project';
import { userName } from '../../../model/user';
import { MembersTable } from '../../../shared/members-table/members-table';
import { UserSearch } from '../../../shared/user-search/user-search';

export interface SpaceMembersData {
  space: DocSpace;
  /** Managers add, change and remove members; the others read the list. */
  canManage: boolean;
}

type Load = 'loading' | 'ready' | 'failed';

/** The members of a documentation space and their roles; each change is saved at once. */
@Component({
  imports: [
    FormsModule,
    MembersTable,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiLabel,
    TuiLoader,
    TuiSelect,
    TuiTextfield,
    UserSearch,
  ],
  selector: 'kn-space-members-dialog',
  styleUrl: './space-members-dialog.scss',
  templateUrl: './space-members-dialog.html',
})
export class SpaceMembersDialog {
  private readonly api = inject(DocSpaceApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<void, SpaceMembersData>>();
  protected readonly space = this.context.data.space;
  protected readonly canManage = this.context.data.canManage;

  protected readonly roles = DOC_SPACE_ROLES;
  protected readonly state = signal<Load>('loading');
  protected readonly members = signal<DocSpaceMember[]>([]);
  protected readonly newRole = signal<DocSpaceRole>('READER');
  protected readonly selectedUser = signal<UserSummary | null>(null);
  protected readonly busy = signal(false);
  protected readonly revision = signal(0);
  protected readonly memberIds = computed(() => this.members().map((member) => member.user.id));
  /** The server refuses to remove or demote the only manager: the row offers neither. */
  protected readonly lastManagerId = computed(() => {
    const managers = this.members().filter((member) => member.role === 'MANAGER');
    return managers.length === 1 ? managers[0].user.id : null;
  });
  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly roleLabel = computed(() => {
    this.translation();
    return (role: DocSpaceRole): string => this.transloco.translate(`spaces.roles.${role}`);
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.api.members(this.space.id).subscribe({
      next: (members) => {
        this.members.set(sortMembers(members));
        this.state.set('ready');
      },
      error: () => this.state.set('failed'),
    });
  }

  protected add(): void {
    const user = this.selectedUser();
    if (!user || this.busy()) {
      return;
    }
    this.save(user, this.newRole(), () => this.selectedUser.set(null));
  }

  /** A refused change bumps the revision, which re-renders the rows with the saved roles. */
  protected changeRole(member: DocSpaceMember, role: DocSpaceRole): void {
    this.save(member.user, role, undefined, () => this.revision.update((value) => value + 1));
  }

  protected remove(member: DocSpaceMember): void {
    const params = { name: userName(member.user), space: this.space.name };
    confirmAction(
      this.dialogs,
      this.transloco,
      'spaces.members.removeTitle',
      'spaces.members.removeConfirm',
      params,
      'spaces.members.remove',
      'primary-destructive',
    )
      .pipe(
        switchMap(() => {
          this.busy.set(true);
          return this.api.removeMember(this.space.id, member.user.id);
        }),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.members.update((members) =>
            members.filter((item) => item.user.id !== member.user.id),
          );
          this.notify(this.transloco.translate('spaces.members.removed', params));
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected close(): void {
    this.context.$implicit.complete();
  }

  private save(
    user: UserSummary,
    role: DocSpaceRole,
    done?: () => void,
    refused?: () => void,
  ): void {
    this.busy.set(true);
    this.api.setMember(this.space.id, user.id, role).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.members.update((members) =>
          sortMembers([...members.filter((item) => item.user.id !== user.id), saved]),
        );
        done?.();
        this.notify(
          this.transloco.translate('spaces.members.roleUpdated', {
            name: userName(user),
            role: this.transloco.translate(`spaces.roles.${role}`),
          }),
        );
      },
      error: (error: unknown) => {
        refused?.();
        this.fail(error);
      },
    });
  }

  private notify(message: string): void {
    this.notifications.open(message, { appearance: 'positive' }).subscribe();
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), {
        appearance: 'negative',
        label: this.transloco.translate('spaces.members.failed'),
      })
      .subscribe();
  }
}

function sortMembers(members: readonly DocSpaceMember[]): DocSpaceMember[] {
  return [...members].sort((a, b) => userName(a.user).localeCompare(userName(b.user)));
}
