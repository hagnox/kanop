// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiButton, TuiDropdown, TuiIcon, TuiTextfield } from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect, TuiTooltip } from '@taiga-ui/kit';
import { UserSummary } from '../../model/project';
import { MemberCell, provideHintsAbove } from '../member-cell/member-cell';

export interface Member<R extends string = string> {
  user: UserSummary;
  role: R;
}

/**
 * Members with their role. Those who manage change a role in place and remove a member; the member
 * the server keeps (the last manager or business owner) gets a hint instead of these controls.
 * Labels come from `labels`: `<labels>.role`, `.actions`, `.roleOf`, `.remove`, `.protected`; the member
 * column reads `common.member` everywhere.
 */
@Component({
  imports: [
    FormsModule,
    MemberCell,
    TranslocoPipe,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiIcon,
    TuiSelect,
    TuiTable,
    TuiTextfield,
    TuiTooltip,
  ],
  providers: [provideHintsAbove()],
  selector: 'kn-members-table',
  templateUrl: './members-table.html',
  styleUrl: './members-table.scss',
})
export class MembersTable<R extends string = string> {
  readonly members = input.required<readonly Member<R>[]>();
  readonly roles = input.required<readonly R[]>();
  readonly roleLabel = input.required<(role: R) => string>();
  readonly canManage = input(false);
  /** The member who can neither be removed nor change role. */
  readonly protectedUserId = input<number | null>(null);
  readonly busy = input(false);
  /** Changing it re-renders the rows, putting back the saved role after a refused change. */
  readonly revision = input(0);
  readonly labels = input.required<string>();
  readonly testIdPrefix = input.required<string>();

  /**
   * `@for` recomputes the key of a rendered row with the current revision too, so a key read from
   * `revision()` in the template never differs: each row keeps the key it was built with.
   */
  protected readonly rows = computed(() => {
    const revision = this.revision();
    return this.members().map((member) => ({ member, key: `${member.user.id}-${revision}` }));
  });

  readonly roleChange = output<{ member: Member<R>; role: R }>();
  readonly remove = output<Member<R>>();

  protected changeRole(member: Member<R>, role: R): void {
    if (role !== member.role) {
      this.roleChange.emit({ member, role });
    }
  }
}
