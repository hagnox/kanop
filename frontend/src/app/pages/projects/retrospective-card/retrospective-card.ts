// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiDataList, TuiDropdown, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { TuiBadge, TuiTextarea } from '@taiga-ui/kit';
import {
  RETROSPECTIVE_CARD_MAX,
  RetrospectiveActionRequest,
  RetrospectiveCard as Card,
} from '../../../model/retrospective';

/** The actions a card can become, in menu order. */
export const RETROSPECTIVE_ACTIONS: readonly {
  key: string;
  request: RetrospectiveActionRequest;
}[] = [
  { key: 'urgentTask', request: { kind: 'TASK', taskType: 'URGENT' } },
  { key: 'recurrentTask', request: { kind: 'TASK', taskType: 'RECURRENT' } },
  { key: 'story', request: { kind: 'STORY' } },
];

/**
 * One anonymous card of a retrospective board: its text, the vote count with the reader's own vote,
 * and the author's in-place edit. The page runs every change.
 */
@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiLabel,
    TuiTextarea,
    TuiTextfield,
  ],
  selector: 'kn-retrospective-card',
  styleUrl: './retrospective-card.scss',
  templateUrl: './retrospective-card.html',
})
export class RetrospectiveCard {
  readonly card = input.required<Card>();
  /** The reader may vote on this board (member, board open). */
  readonly canVote = input(false);
  readonly votesLeft = input(0);
  readonly busy = input(false);
  /** The Product Owner or Scrum Master turns the card into an action (open board, none yet). */
  readonly canAct = input(false);
  /** Key of the project, for the reference of the action. */
  readonly projectKey = input('');
  readonly toggleVote = output<Card>();
  readonly save = output<{ card: Card; text: string }>();
  readonly remove = output<Card>();
  readonly act = output<{ card: Card; request: RetrospectiveActionRequest }>();

  protected readonly max = RETROSPECTIVE_CARD_MAX;
  protected readonly actions = RETROSPECTIVE_ACTIONS;
  protected readonly menuOpen = signal(false);
  protected readonly editing = signal(false);
  protected readonly draft = linkedSignal(() => this.card().text);
  protected readonly testId = computed(() => `kn-retrospective-card-${this.card().id}`);
  /** A vote can be taken back at any time; a new one needs a vote left. */
  protected readonly voteEnabled = computed(
    () => this.canVote() && (this.card().voted || this.votesLeft() > 0),
  );
  protected readonly canSave = computed(() => {
    const text = this.draft().trim();
    return text.length > 0 && text !== this.card().text;
  });

  /** KAN-T12 for a task, KAN-12 for a story, like the search. */
  protected readonly actionRef = computed(() => {
    const action = this.card().action;
    if (!action) {
      return '';
    }
    return `${this.projectKey()}-${action.kind === 'TASK' ? 'T' : ''}${action.uid}`;
  });

  protected pick(request: RetrospectiveActionRequest): void {
    this.menuOpen.set(false);
    this.act.emit({ card: this.card(), request });
  }

  protected startEdit(): void {
    this.draft.set(this.card().text);
    this.editing.set(true);
  }

  protected cancel(): void {
    this.editing.set(false);
  }

  protected submit(): void {
    if (this.canSave()) {
      this.save.emit({ card: this.card(), text: this.draft().trim() });
    }
    this.editing.set(false);
  }
}
