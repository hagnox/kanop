// SPDX-License-Identifier: AGPL-3.0-only
import { computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KanopEvent } from '../../model/event';
import { PLANNING_POKER_APP, PokerVote, PokerVoteEvent } from '../../model/poker';
import { onProjectEvents } from '../events/live-events';
import { RESET_EVENT } from '../events/wire';
import { ProjectContext } from '../project/project-context';
import { PokerApi } from './poker-api';

export interface OpenPokerVotes {
  /** Stories with an open vote; empty while the app is off or for readers outside the Scrum Team. */
  readonly storyIds: () => ReadonlySet<number>;
  /** The open vote of the story is the place to land: the planning poker tab. */
  has(storyId: number): boolean;
}

/**
 * The stories of the project with an open planning poker vote, kept current by the `pokerVote`
 * events, for the badges of the boards and lists. Call it in an injection context.
 */
export function openPokerVotes(projectId: () => number | null): OpenPokerVotes {
  const api = inject(PokerApi);
  const context = inject(ProjectContext);
  const ids = signal<ReadonlySet<number>>(new Set());
  const enabled = computed(() => context.isAppActive(PLANNING_POKER_APP) && context.inScrumTeam());
  const project = computed(() => (enabled() ? projectId() : null));

  const load = (id: number | null) => {
    if (id === null) {
      ids.set(new Set());
      return;
    }
    api.list(id).subscribe({
      next: (votes) => {
        if (project() === id) {
          ids.set(new Set(votes.map((vote) => vote.storyId)));
        }
      },
      error: () => ids.set(new Set()),
    });
  };

  effect(() => {
    const id = project();
    untracked(() => load(id));
  });
  const apply = (projectOfVote: number, vote: Pick<PokerVote, 'storyId' | 'state'>) => {
    if (projectOfVote !== project()) {
      return;
    }
    ids.update((current) => {
      const next = new Set(current);
      if (vote.state === 'OPEN') {
        next.add(vote.storyId);
      } else {
        next.delete(vote.storyId);
      }
      return next;
    });
  };
  onProjectEvents(project, 'pokerVote', (event: KanopEvent, id) => {
    if (event.type === RESET_EVENT) {
      load(id);
    } else if (event.item) {
      apply(id, event.item as PokerVoteEvent);
    }
  });
  api.changed.pipe(takeUntilDestroyed()).subscribe((vote) => apply(vote.projectId, vote));

  return { storyIds: ids.asReadonly(), has: (storyId) => ids().has(storyId) };
}
