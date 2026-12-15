// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDropdown,
  TuiIcon,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { onProjectEvents } from '../../../core/events/live-events';
import { RESET_EVENT } from '../../../core/events/wire';
import { PokerApi } from '../../../core/poker/poker-api';
import { ProjectContext } from '../../../core/project/project-context';
import { Story } from '../../../model/backlog';
import { KanopEvent } from '../../../model/event';
import {
  PokerRound,
  PokerVote,
  PokerVoteEvent,
  currentRound,
  revealedValues,
} from '../../../model/poker';
import { UserSummary } from '../../../model/project';
import { userName } from '../../../model/user';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';

/** One line of the current round: a voter, whether they played and, once revealed, their card. */
interface Seat {
  user: UserSummary;
  voted: boolean;
  card: string | null;
  mine: boolean;
}

/**
 * The planning poker tab of a story: the open vote with the deck, who has voted, the facilitator's
 * actions (reveal, new round, set the estimate, close) and the earlier rounds and votes. Follows the
 * `pokerVote` events, which never carry another member's card before the reveal.
 */
@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiIcon,
    TuiLabel,
    TuiSelect,
    TuiSkeleton,
    TuiTextfield,
    UserAvatar,
  ],
  selector: 'kn-poker-panel',
  styleUrl: './poker-panel.scss',
  templateUrl: './poker-panel.html',
})
export class PokerPanel {
  private readonly api = inject(PokerApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);

  readonly projectId = input.required<number>();
  readonly story = input.required<Story>();

  protected readonly votes = signal<PokerVote[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly estimateDraft = signal<number | null>(null);
  protected readonly placeholders = [1, 2, 3];

  /** The open vote of the story, else null; the server keeps at most one. */
  protected readonly vote = computed(
    () => this.votes().find((vote) => vote.state === 'OPEN') ?? null,
  );
  protected readonly closedVotes = computed(() =>
    this.votes().filter((vote) => vote.state === 'CLOSED'),
  );
  protected readonly round = computed(() => {
    const vote = this.vote();
    return vote ? currentRound(vote) : null;
  });
  protected readonly earlierRounds = computed(
    () => this.vote()?.rounds.slice(0, -1).reverse() ?? [],
  );
  protected readonly seats = computed<Seat[]>(() => {
    const vote = this.vote();
    const round = this.round();
    return vote && round ? seats(vote, round, this.context.myId()) : [];
  });
  protected readonly votedCount = computed(() => this.seats().filter((seat) => seat.voted).length);
  protected readonly canOpen = computed(
    () =>
      this.context.canFacilitatePoker() &&
      this.vote() === null &&
      (this.story().state === 'ACCEPTED' || this.story().state === 'ESTIMATED'),
  );
  protected readonly canVote = computed(
    () => this.context.canVotePoker() && this.round()?.state === 'VOTING',
  );
  protected readonly facilitator = this.context.canFacilitatePoker;
  /** Numeric cards of the deck for the estimate select (the "?" card is no estimate). */
  protected readonly estimateValues = computed(() =>
    (this.vote()?.cards ?? []).filter((card) => card !== '?').map(Number),
  );
  protected readonly revealedValues = computed(() => {
    const round = this.round();
    return round?.state === 'REVEALED' ? revealedValues(round) : [];
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const storyId = this.story().id;
      untracked(() => this.load(projectId, storyId));
    });
    // The most played revealed value is the default estimate, until the facilitator picks one.
    effect(() => {
      const values = this.revealedValues();
      untracked(() => this.estimateDraft.set(values[0] ?? null));
    });
    onProjectEvents(this.projectId, 'pokerVote', (event) => this.receive(event));
  }

  protected reload(): void {
    this.load(this.projectId(), this.story().id);
  }

  protected open(): void {
    this.run('open', this.api.open(this.projectId(), this.story().id));
  }

  protected play(card: string): void {
    const vote = this.vote();
    if (vote && vote.myCard !== card) {
      this.run('play', this.api.play(this.projectId(), vote.id, card));
    }
  }

  protected reveal(): void {
    this.withVote('reveal', (id) => this.api.reveal(this.projectId(), id));
  }

  protected newRound(): void {
    this.withVote('round', (id) => this.api.newRound(this.projectId(), id));
  }

  protected setEstimate(): void {
    const effort = this.estimateDraft();
    if (effort !== null) {
      this.withVote('estimate', (id) => this.api.estimate(this.projectId(), id, effort));
    }
  }

  protected close(): void {
    this.withVote('close', (id) => this.api.close(this.projectId(), id));
  }

  protected name(user: UserSummary | null): string {
    return user ? userName(user) : '';
  }

  protected roundCards(round: PokerRound): string {
    return round.votes.map((vote) => `${userName(vote.voter)}: ${vote.card ?? '-'}`).join(', ');
  }

  protected readonly effortLabel = (value: number | null): string =>
    value === null ? '' : String(value);

  private withVote(action: string, call: (voteId: number) => ReturnType<PokerApi['reveal']>): void {
    const vote = this.vote();
    if (vote) {
      this.run(action, call(vote.id));
    }
  }

  private run(action: string, request: ReturnType<PokerApi['reveal']>): void {
    this.busy.set(action);
    request.subscribe({
      next: (vote) => {
        this.busy.set(null);
        this.upsert(vote);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
        this.reload();
      },
    });
  }

  private load(projectId: number, storyId: number): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(projectId, storyId).subscribe({
      next: (votes) => {
        this.votes.set(votes);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  private receive(event: KanopEvent): void {
    if (event.type === RESET_EVENT) {
      this.reload();
      return;
    }
    // The event only says that the vote changed: it is read again, with this reader's own card.
    const notice = event.item as PokerVoteEvent | null;
    if (notice && notice.storyId === this.story().id) {
      this.api.get(this.projectId(), notice.voteId).subscribe({
        next: (vote) => this.upsert(vote),
        error: () => this.reload(),
      });
    }
  }

  private upsert(vote: PokerVote): void {
    // Newest first, as the server lists them; a vote is replaced in place.
    this.votes.update((votes) =>
      votes.some((known) => known.id === vote.id)
        ? votes.map((known) => (known.id === vote.id ? vote : known))
        : [vote, ...votes],
    );
  }
}

/** The voters who may vote now, then those who played but no longer may, each once. */
function seats(vote: PokerVote, round: PokerRound, myId: number | null): Seat[] {
  const played = new Map(round.votes.map((card) => [card.voter.id, card]));
  const users = [...vote.voters];
  for (const card of round.votes) {
    if (!users.some((user) => user.id === card.voter.id)) {
      users.push(card.voter);
    }
  }
  return users.map((user) => {
    const card = played.get(user.id);
    const mine = user.id === myId;
    return {
      user,
      voted: card !== undefined,
      card: mine && round.state === 'VOTING' ? vote.myCard : (card?.card ?? null),
      mine,
    };
  });
}
