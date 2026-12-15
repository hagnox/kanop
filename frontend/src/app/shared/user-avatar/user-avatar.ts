// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TuiSizeXS, TuiSizeXXL } from '@taiga-ui/core';
import { TuiAutoColorPipe, TuiAvatar, TuiAvatarOutline, TuiInitialsPipe } from '@taiga-ui/kit';
import { UserSummary } from '../../model/project';
import { userName } from '../../model/user';
import { appUrl } from '../../core/app-url';

/** What an avatar needs from any user DTO: the names for the initials and the photo URL. */
export type AvatarUser = Pick<UserSummary, 'username' | 'firstName' | 'lastName' | 'photoUrl'>;

/**
 * Avatar of a user: the photo (`src`, else the user's `photoUrl`), else (and when the photo fails to
 * load) the initials on a background derived from the name by Taiga's `tuiAutoColor`; a user icon
 * without user nor name (unassigned). Decorative unless `label` is given: the name is then its
 * accessible name, otherwise it must be written next to it or carried by the control around it.
 */
@Component({
  imports: [TuiAutoColorPipe, TuiAvatar, TuiAvatarOutline, TuiInitialsPipe],
  selector: 'kn-user-avatar',
  styleUrl: './user-avatar.scss',
  templateUrl: './user-avatar.html',
})
export class UserAvatar {
  readonly user = input<AvatarUser | null>(null);
  /** Overrides the name taken from `user`. */
  readonly name = input<string | null>(null);
  readonly size = input<TuiSizeXS | TuiSizeXXL>('s');
  /** Overrides the user's photo (e.g. the preview of a photo being chosen). */
  readonly src = input<string | null>(null);
  /** Colour of a ring around the avatar (Taiga `tuiAvatarOutline`), none when null. */
  readonly ring = input<string | null>(null);
  readonly label = input<string | null>(null);

  protected readonly displayName = computed(() => {
    const user = this.user();
    return this.name() ?? (user ? userName(user) : '');
  });
  protected readonly photo = computed(() => {
    const url = this.src() ?? this.user()?.photoUrl ?? null;
    return url === null ? null : appUrl(url);
  });
}
