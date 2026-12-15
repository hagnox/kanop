// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiLabel,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiSegmented, TuiSkeleton, TuiTextarea } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { Observable, switchMap, tap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { RESET_EVENT } from '../../../core/events/wire';
import { onProjectEvents } from '../../../core/events/live-events';
import { SprintApi } from '../../../core/planning/sprint-api';
import { ProjectContext } from '../../../core/project/project-context';
import { RetrospectiveApi } from '../../../core/retrospective/retrospective-api';
import { KanopEvent } from '../../../model/event';
import { Sprint } from '../../../model/planning';
import {
  RETROSPECTIVE_APP,
  RETROSPECTIVE_CARD_MAX,
  RETROSPECTIVE_TEMPLATES,
  RetrospectiveActionRequest,
  RetrospectiveBoard,
  RetrospectiveCard as Card,
  RetrospectiveTemplate,
} from '../../../model/retrospective';
import { RetrospectiveCard } from '../retrospective-card/retrospective-card';
import { PageHeader } from '../../../shared/page-header/page-header';

/**
 * The retrospective board of one sprint (retrospective app), reached from the sprint details. The
 * cards come without author; the board follows the changes of the other members live. Without the
 * app active the page only points to Project settings > Apps.
 */
@Component({
  imports: [
    PageHeader,
    FormsModule,
    RetrospectiveCard,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiLabel,
    TuiLink,
    TuiNotification,
    TuiSegmented,
    TuiSkeleton,
    TuiTextarea,
    TuiTextfield,
  ],
  selector: 'kn-project-retrospective',
  styleUrl: './project-retrospective.scss',
  templateUrl: './project-retrospective.html',
})
export class ProjectRetrospective {
  private readonly api = inject(RetrospectiveApi);
  private readonly sprints = inject(SprintApi);
  private readonly route = inject(ActivatedRoute);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  /** The sprint in the URL: its reference (`S7`), or its id in links written before references. */
  protected readonly sprintRef = computed(() => {
    const ref = this.params().get('sprintId') ?? '';
    return /^[A-Za-z0-9]{1,18}$/.test(ref) ? ref : null;
  });
  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  protected readonly active = computed(() => this.context.isAppActive(RETROSPECTIVE_APP));

  protected readonly sprint = signal<Sprint | null>(null);
  protected readonly board = signal<RetrospectiveBoard | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly notFound = signal(false);
  protected readonly opening = signal(false);
  protected readonly closing = signal(false);
  protected readonly busyCard = signal<number | null>(null);
  protected readonly adding = signal<string | null>(null);
  protected readonly drafts = signal<Record<string, string>>({});
  protected readonly template = signal<RetrospectiveTemplate>('KEEP_IMPROVE_IDEAS');
  private reads = 0;

  protected readonly templates = RETROSPECTIVE_TEMPLATES;
  protected readonly cardMax = RETROSPECTIVE_CARD_MAX;
  protected readonly open = computed(() => this.board()?.state === 'OPEN');
  protected readonly templateIndex = computed(() => this.templates.indexOf(this.template()));

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const sprintRef = this.sprintRef();
      const active = this.active();
      untracked(() => {
        if (projectId !== null && sprintRef !== null && active) {
          this.load(projectId, sprintRef);
        }
      });
    });
    onProjectEvents(this.projectId, 'retrospective', (event) => this.receive(event));
  }

  protected cardsIn(column: string): Card[] {
    return (this.board()?.cards ?? []).filter((card) => card.column === column);
  }

  protected draft(column: string): string {
    return this.drafts()[column] ?? '';
  }

  protected setDraft(column: string, text: string): void {
    this.drafts.update((drafts) => ({ ...drafts, [column]: text }));
  }

  protected selectTemplate(index: number): void {
    this.template.set(this.templates[index] ?? 'KEEP_IMPROVE_IDEAS');
  }

  protected reload(): void {
    const projectId = this.projectId();
    const sprintRef = this.sprintRef();
    if (projectId !== null && sprintRef !== null) {
      this.load(projectId, sprintRef);
    }
  }

  protected openBoard(): void {
    const projectId = this.projectId();
    const sprintId = this.sprint()?.id ?? null;
    if (projectId === null || sprintId === null || this.opening()) {
      return;
    }
    this.opening.set(true);
    this.run(this.api.open(projectId, sprintId, this.template()), () => this.opening.set(false));
  }

  protected closeBoard(): void {
    const board = this.board();
    const projectId = this.projectId();
    if (!board || projectId === null) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'retrospective.closeTitle',
      'retrospective.closeContent',
      undefined,
      'retrospective.close',
    ).subscribe(() => {
      this.closing.set(true);
      this.run(
        this.api.close(projectId, board.id),
        () => this.closing.set(false),
        'retrospective.closed',
      );
    });
  }

  protected addCard(column: string): void {
    const board = this.board();
    const projectId = this.projectId();
    const text = this.draft(column).trim();
    if (!board || projectId === null || !text || this.adding()) {
      return;
    }
    this.adding.set(column);
    this.run(this.api.addCard(projectId, board.id, { column, text }), (ok) => {
      this.adding.set(null);
      if (ok) {
        this.setDraft(column, '');
      }
    });
  }

  protected toggleVote(card: Card): void {
    this.onCard(card, (projectId, boardId) =>
      card.voted
        ? this.api.unvote(projectId, boardId, card.id)
        : this.api.vote(projectId, boardId, card.id),
    );
  }

  protected saveCard(change: { card: Card; text: string }): void {
    this.onCard(change.card, (projectId, boardId) =>
      this.api.updateCard(projectId, boardId, change.card.id, {
        column: change.card.column,
        text: change.text,
      }),
    );
  }

  protected removeCard(card: Card): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'retrospective.card.deleteTitle',
      'retrospective.card.deleteContent',
      undefined,
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.onCard(card, (projectId, boardId) => this.api.deleteCard(projectId, boardId, card.id)),
    );
  }

  protected createAction(change: { card: Card; request: RetrospectiveActionRequest }): void {
    this.onCard(
      change.card,
      (projectId, boardId) =>
        this.api.createAction(projectId, boardId, change.card.id, change.request),
      'retrospective.action.created',
    );
  }

  private onCard(
    card: Card,
    call: (projectId: number, boardId: number) => Observable<RetrospectiveBoard>,
    successKey?: string,
  ): void {
    const board = this.board();
    const projectId = this.projectId();
    if (!board || projectId === null || this.busyCard() !== null) {
      return;
    }
    this.busyCard.set(card.id);
    this.run(call(projectId, board.id), () => this.busyCard.set(null), successKey);
  }

  private run(
    call: Observable<RetrospectiveBoard>,
    done: (ok: boolean) => void,
    successKey?: string,
  ): void {
    call.subscribe({
      next: (board) => {
        this.reads++;
        this.board.set(board);
        done(true);
        if (successKey) {
          this.notify(this.transloco.translate(successKey), 'positive');
        }
      },
      error: (error: unknown) => {
        done(false);
        this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
        this.reload();
      },
    });
  }

  private load(projectId: number, sprintRef: string): void {
    this.loading.set(true);
    this.failed.set(false);
    this.notFound.set(false);
    this.sprints
      .get(projectId, sprintRef)
      .pipe(
        tap((sprint) => this.sprint.set(sprint)),
        switchMap((sprint) => this.api.listForSprint(projectId, sprint.id)),
      )
      .subscribe({
        next: (boards) => {
          const found = boards[0];
          if (!found) {
            this.board.set(null);
            this.loading.set(false);
            return;
          }
          this.api.get(projectId, found.id).subscribe({
            next: (board) => {
              this.board.set(board);
              this.loading.set(false);
            },
            error: (error: unknown) => this.loadFailed(error),
          });
        },
        error: (error: unknown) => this.loadFailed(error),
      });
  }

  private loadFailed(error: unknown): void {
    this.loading.set(false);
    const code = apiError(error).code;
    if (code === 'SPRINT_NOT_FOUND' || code === 'RETROSPECTIVE_NOT_FOUND') {
      this.notFound.set(true);
    } else {
      this.failed.set(true);
    }
  }

  // The events carry the board id only: the board is read again, rendered for this reader. Without a board shown,
  // a created one may be this sprint's.
  private receive(event: KanopEvent): void {
    const shown = this.board();
    if (event.type === RESET_EVENT || (!shown && event.change === 'created')) {
      this.reload();
    } else if (shown && event.id === shown.id) {
      if (event.change === 'deleted') {
        this.board.set(null);
      } else {
        this.refresh(shown.id);
      }
    }
  }

  // Answers may come back out of order during a burst of changes: only the last read is shown.
  private refresh(boardId: number): void {
    const projectId = this.projectId();
    if (projectId === null) {
      return;
    }
    const read = ++this.reads;
    this.api.get(projectId, boardId).subscribe({
      next: (board) => {
        if (read === this.reads) {
          this.board.set(board);
        }
      },
      error: () => {
        if (read === this.reads) {
          this.reload();
        }
      },
    });
  }

  private notify(message: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(message, { appearance }).subscribe();
  }
}
