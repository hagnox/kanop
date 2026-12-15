// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, tuiHintOptionsProvider } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { UserSummary } from '../../model/project';
import { fullName, userLabel } from '../../model/user';
import { UserAvatar } from '../user-avatar/user-avatar';

/**
 * Hints above their host, in the first of these directions that fits: below it, in a member table, a
 * hint covers the next line's controls and swallows the next click on them. A single `top-start` is
 * not enough near the right edge or at 375 px (Taiga's fallback order tries the bottom first).
 */
export function provideHintsAbove() {
  return tuiHintOptionsProvider({ direction: ['top-start', 'top', 'top-end'] });
}

/**
 * Member cell of the team and project member lists: avatar and "First Last (username)" on one line,
 * the name ellipsized with the full text in a hint (the login never broken at its hyphens), then the "Team owner" badge and the badge of the
 * mapping managing the row. Test ids are `<testIdPrefix>-name|hint-login|owner-badge|managed-badge`.
 */
@Component({
  imports: [TranslocoPipe, TuiBadge, TuiHint, UserAvatar],
  selector: 'kn-member-cell',
  providers: [provideHintsAbove()],
  styleUrl: './member-cell.scss',
  templateUrl: './member-cell.html',
})
export class MemberCell {
  readonly user = input.required<UserSummary>();
  readonly owner = input(false);
  /** Name of the mapping managing the membership, null when edited by hand. */
  readonly source = input<string | null | undefined>(null);
  readonly testIdPrefix = input.required<string>();

  protected readonly label = computed(() => userLabel(this.user()));
  protected readonly fullName = computed(() => fullName(this.user()));
  // tuiHintOverflow only shows plain text; the hint template keeps the login whole.
  protected readonly nameOverflows = signal(false);
}
