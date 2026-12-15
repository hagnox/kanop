// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, input, model, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiDataList, TuiDropdown, TuiHint, TuiHintOverflow } from '@taiga-ui/core';
import { UserSummary } from '../../model/project';
import { userName } from '../../model/user';
import { UserAvatar } from '../user-avatar/user-avatar';

/** Avatars shown before the rest goes into the "+n" menu. */
export const VISIBLE_MEMBERS = 5;

/**
 * Jira-style member filter: one toggle avatar per member (pressed ones keep only their items), the
 * members past `VISIBLE_MEMBERS` in a "+n" menu. An empty selection filters nothing. Given the
 * project's current members, the people who are no longer members come last, in the menu only,
 * under their own label: they are not taken for people working on the project.
 */
@Component({
  imports: [
    NgTemplateOutlet,
    TranslocoPipe,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiHintOverflow,
    UserAvatar,
  ],
  selector: 'kn-member-filter',
  templateUrl: './member-filter.html',
  styleUrl: './member-filter.scss',
  host: { role: 'group', '[attr.aria-label]': 'label()', '[hidden]': 'members().length === 0' },
})
export class MemberFilter {
  readonly members = input.required<readonly UserSummary[]>();
  readonly selected = model<readonly number[]>([]);
  /** Accessible name of the group, e.g. "Filter by responsible". */
  readonly label = input.required<string>();
  readonly testId = input.required<string>();
  /** Ids of the project's current members; null keeps everyone together. */
  readonly current = input<ReadonlySet<number> | null>(null);

  protected readonly moreOpen = signal(false);
  private readonly present = computed(() => {
    const current = this.current();
    return current ? this.members().filter((member) => current.has(member.id)) : this.members();
  });
  protected readonly former = computed(() => {
    const current = this.current();
    return current ? this.members().filter((member) => !current.has(member.id)) : [];
  });
  protected readonly visible = computed(() => this.present().slice(0, VISIBLE_MEMBERS));
  protected readonly hidden = computed(() => this.present().slice(VISIBLE_MEMBERS));
  protected readonly moreCount = computed(() => this.hidden().length + this.former().length);
  private readonly pickedInMenu = computed(() =>
    [...this.hidden(), ...this.former()].filter((member) => this.isSelected(member)),
  );
  protected readonly hiddenSelected = computed(() => this.pickedInMenu().length);
  protected readonly name = userName;
  /** People picked inside the "+n" menu, named on the button: it shows neither them nor the group. */
  protected readonly pickedNames = computed(() => this.pickedInMenu().map(userName).join(', '));

  constructor() {
    // A picked member who leaves the list (another sprint, another view) would keep filtering with no
    // avatar left to unpick.
    effect(() => {
      const present = new Set(this.members().map((member) => member.id));
      const picked = untracked(this.selected);
      const kept = picked.filter((id) => present.has(id));
      if (kept.length !== picked.length) {
        this.selected.set(kept);
      }
    });
  }

  protected joined(parts: readonly string[]): string {
    return parts.filter((part) => part !== '').join(' · ');
  }

  protected isSelected(member: UserSummary): boolean {
    return this.selected().includes(member.id);
  }

  protected toggle(member: UserSummary): void {
    this.selected.update((ids) =>
      ids.includes(member.id) ? ids.filter((id) => id !== member.id) : [...ids, member.id],
    );
  }
}

/** Distinct users of a list, sorted by name, for the member filter. */
export function distinctUsers(users: readonly (UserSummary | null)[]): UserSummary[] {
  const byId = new Map<number, UserSummary>();
  for (const user of users) {
    if (user !== null && !byId.has(user.id)) {
      byId.set(user.id, user);
    }
  }
  return [...byId.values()].sort((a, b) => userName(a).localeCompare(userName(b)));
}

/** Whether an item passes the member filter: no member picked, or its user is one of them. */
export function matchesMembers(user: UserSummary | null, selected: readonly number[]): boolean {
  return selected.length === 0 || (user !== null && selected.includes(user.id));
}
