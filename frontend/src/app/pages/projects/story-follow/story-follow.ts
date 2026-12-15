// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon, TuiNotificationService } from '@taiga-ui/core';
import { Observable } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { FollowerApi } from '../../../core/followers/follower-api';
import { pluralKey } from '../../../core/i18n/plural';
import { Followers } from '../../../model/follower';

const MAX_NAMES = 10;

@Component({
  imports: [TranslocoPipe, TuiButton, TuiHint, TuiIcon],
  selector: 'kn-story-follow',
  styleUrl: './story-follow.scss',
  templateUrl: './story-follow.html',
})
export class StoryFollow {
  private readonly api = inject(FollowerApi);
  private readonly auth = inject(Auth);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  /** Emits once the active language's translations are loaded, so texts built in code follow. */
  private readonly translation = toSignal(this.transloco.selectTranslation());

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  readonly writable = input(false);

  protected readonly followers = signal<Followers | null>(null);
  protected readonly busy = signal(false);
  protected readonly summaryId = computed(() => `kn-story-follow-${this.storyId()}-summary`);
  protected readonly title = computed(() => {
    const followers = this.followers();
    if (!followers) {
      return '';
    }
    this.translation();
    const count = this.transloco.translate(
      pluralKey(this.transloco, 'followers.count', followers.count),
      { count: followers.count },
    );
    if (!this.writable()) {
      return count;
    }
    const state = followers.following ? 'followers.following' : 'followers.notFollowing';
    return `${this.transloco.translate(state)} · ${count}`;
  });
  protected readonly detail = computed(() => {
    const followers = this.followers();
    this.translation();
    if (!followers?.count) {
      return this.transloco.translate('followers.none');
    }
    const me = this.auth.me()?.id;
    const names = followers.followers
      .slice(0, MAX_NAMES)
      .map((user) =>
        user.id === me
          ? this.transloco.translate('followers.you')
          : `${user.firstName} ${user.lastName}`.trim() || user.username,
      )
      .join(', ');
    const more = followers.followers.length > MAX_NAMES ? '…' : '';
    return this.transloco.translate('followers.list', { names: names + more });
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const storyId = this.storyId();
      untracked(() => {
        this.followers.set(null);
        this.fetch(projectId, storyId);
      });
    });
  }

  /** Re-reads the followers, e.g. after a comment made the user an automatic follower. */
  reload(): void {
    this.fetch(this.projectId(), this.storyId());
  }

  protected toggle(): void {
    const current = this.followers();
    if (!current || this.busy()) {
      return;
    }
    const following = !current.following;
    const request: Observable<Followers> = following
      ? this.api.follow(this.projectId(), this.storyId())
      : this.api.unfollow(this.projectId(), this.storyId());
    this.busy.set(true);
    request.subscribe({
      next: (followers) => {
        this.busy.set(false);
        this.followers.set(followers);
        this.notifications
          .open(
            this.transloco.translate(following ? 'followers.followed' : 'followers.unfollowed'),
            { appearance: 'positive' },
          )
          .subscribe();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  private fetch(projectId: number, storyId: number): void {
    this.api.list(projectId, storyId).subscribe({
      next: (followers) => {
        if (projectId === this.projectId() && storyId === this.storyId()) {
          this.followers.set(followers);
        }
      },
      // Following is secondary to the drawer: on failure the control simply stays hidden.
      error: () => undefined,
    });
  }
}
