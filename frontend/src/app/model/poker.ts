// SPDX-License-Identifier: AGPL-3.0-only
import type { PlanningPokerType, UserSummary } from './project';

export const PLANNING_POKER_APP = 'planning-poker';

export type PokerVoteState = 'OPEN' | 'CLOSED';
export type PokerRoundState = 'VOTING' | 'REVEALED';

/** A card played in a round: `card` is null until the round is revealed, whoever reads it. */
export interface PokerCard {
  voter: UserSummary;
  card: string | null;
  votedAt: string;
}

export interface PokerRound {
  number: number;
  state: PokerRoundState;
  revealedAt: string | null;
  votes: PokerCard[];
}

/**
 * Backend `PokerVoteDto`, as the signed-in user sees it: `myCard` is their own card in the current
 * round, the only card readable before the reveal; `cards` is the deck of the project's scale.
 */
export interface PokerVote {
  id: number;
  projectId: number;
  storyId: number;
  storyUid: number;
  storyName: string;
  state: PokerVoteState;
  scale: PlanningPokerType;
  cards: string[];
  voters: UserSummary[];
  round: number;
  roundState: PokerRoundState;
  rounds: PokerRound[];
  myCard: string | null;
  estimate: number | null;
  openedBy: UserSummary | null;
  openedAt: string;
  closedBy: UserSummary | null;
  closedAt: string | null;
  updatedAt: string;
}

/**
 * Item of a `pokerVote` event: where the vote stands, no card and no voter. The vote itself is read again
 * (`GET /poker-votes/{voteId}`), with the reader's own card.
 */
export interface PokerVoteEvent {
  voteId: number;
  storyId: number;
  state: PokerVoteState;
  roundNumber: number;
  roundState: PokerRoundState;
}

/** The current round of a vote. */
export function currentRound(vote: PokerVote): PokerRound {
  return vote.rounds[vote.rounds.length - 1];
}

/** Numeric cards of a revealed round, most played first then smallest: the facilitator's choices. */
export function revealedValues(round: PokerRound): number[] {
  const counts = new Map<number, number>();
  for (const vote of round.votes) {
    const value = vote.card === null ? NaN : Number(vote.card);
    if (Number.isFinite(value)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([value]) => value);
}
