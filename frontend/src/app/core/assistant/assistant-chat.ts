// SPDX-License-Identifier: AGPL-3.0-only
import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subscription, of, switchMap } from 'rxjs';
import {
  AssistantConversation,
  AssistantEvent,
  AssistantMessage,
  AssistantStatus,
} from '../../model/assistant';
import { apiError } from '../api-error';
import { AssistantApi } from './assistant-api';
import { AssistantContext } from './assistant-context';

/**
 * A turn or a request that failed; `retry` is the text to send again, when there is one, and
 * `shownId` the message that carried it, still in the log when the server had stored it.
 */
export interface AssistantFailure {
  code: string;
  resetsAt: string | null;
  retry: string | null;
  shownId?: number;
}

export interface AssistantRunning {
  toolName: string;
  arguments: Record<string, unknown>;
}

interface Shown {
  id: number;
  title: string;
  projectId: number | null;
}

/** Codes that come from the settings: the status is read again so the panel says why. */
const SETTINGS_CODES = new Set([
  'ASSISTANT_NOT_ENABLED',
  'ASSISTANT_PROJECT_NOT_ALLOWED',
  'ASSISTANT_USAGE_CAP_REACHED',
]);

/**
 * The conversation shown in the assistant panel. A conversation stays on the project it started
 * on (the server refuses another one), so the panel shows the latest conversation of the page's
 * project and starts a new one there. Kept while the panel is closed.
 */
@Service()
export class AssistantChat {
  private readonly api = inject(AssistantApi);
  private readonly context = inject(AssistantContext);

  /** Null until read, and when it cannot be read: the panel is not offered then. */
  readonly status = signal<AssistantStatus | null>(null);
  readonly conversation = signal<Shown | null>(null);
  readonly messages = signal<readonly AssistantMessage[]>([]);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly streaming = signal(false);
  readonly running = signal<AssistantRunning | null>(null);
  readonly failure = signal<AssistantFailure | null>(null);
  /** The last turn was stopped: said in the log until the next one. */
  readonly stopped = signal(false);
  /** The composer's text: kept when a message fails, so it can be sent again. */
  readonly draft = signal('');
  readonly waiting = computed(() =>
    this.messages().some(
      (message) => message.confirmation === 'PENDING' || message.confirmation === 'RUNNING',
    ),
  );

  private shownFor: number | null | undefined;
  private load = Subscription.EMPTY;
  private turn = Subscription.EMPTY;
  private statusRead = Subscription.EMPTY;
  private localId = 0;

  constructor() {
    effect(() => {
      this.context.projectId();
      untracked(() => this.refreshStatus());
    });
  }

  refreshStatus(): void {
    this.statusRead.unsubscribe();
    this.statusRead = this.api.status(this.context.projectId()).subscribe({
      next: (status) => this.status.set(status),
      error: () => this.status.set(null),
    });
  }

  /** Shows the latest conversation of the context's project, unless it is shown already. */
  syncWithContext(): void {
    const projectId = this.context.projectId();
    if (this.shownFor === projectId && !this.loadFailed()) {
      return;
    }
    this.shownFor = projectId;
    this.reset();
    this.loading.set(true);
    this.load = this.api
      .list()
      .pipe(
        switchMap((list) => {
          const latest = list.find((item) => item.projectId === projectId);
          return latest ? this.api.get(latest.id) : of(null);
        }),
      )
      .subscribe({
        next: (conversation) => {
          this.loading.set(false);
          if (conversation) {
            this.show(conversation);
          }
        },
        error: () => {
          this.loading.set(false);
          this.loadFailed.set(true);
        },
      });
  }

  /** Reads the conversation again (after a failed read). */
  reload(): void {
    this.shownFor = undefined;
    this.syncWithContext();
  }

  newConversation(): void {
    this.reset();
    this.shownFor = this.context.projectId();
  }

  send(): void {
    const content = this.draft().trim();
    if (!content || this.streaming() || this.loading()) {
      return;
    }
    const request = {
      content,
      projectId: this.context.projectId(),
      sprintId: this.context.sprintId(),
    };
    const failed = this.failure();
    // The same text sent again after a failure takes the place of the failed message.
    if (failed?.shownId !== undefined && failed.retry === content) {
      this.messages.update((list) => list.filter((message) => message.id !== failed.shownId));
    }
    this.failure.set(null);
    this.stopped.set(false);
    this.draft.set('');
    // The server cancels the changes still waiting when a new message comes.
    this.messages.update((list) =>
      list.map((message) =>
        message.confirmation === 'PENDING' ? { ...message, confirmation: 'CANCELLED' } : message,
      ),
    );
    this.append({ ...emptyMessage(--this.localId), role: 'USER', content });
    const shown = this.conversation();
    this.run(shown ? this.api.send(shown.id, request) : this.api.start(request), content);
  }

  /** Sends the failed text again (or what the composer holds now). */
  retry(): void {
    const text = this.draft().trim() || this.failure()?.retry;
    if (text) {
      this.draft.set(text);
      this.send();
    }
  }

  confirm(messageId: number): void {
    const shown = this.conversation();
    if (!shown || this.streaming()) {
      return;
    }
    this.failure.set(null);
    this.patch(messageId, { confirmation: 'RUNNING' });
    this.run(this.api.confirm(shown.id, messageId), null);
  }

  cancel(messageId: number): void {
    const shown = this.conversation();
    if (!shown || this.streaming()) {
      return;
    }
    this.failure.set(null);
    this.run(this.api.cancel(shown.id, messageId), null);
  }

  /**
   * Stops showing the turn. The server still finishes it (the tools run in the request), so the
   * conversation is read again to show what it stored.
   */
  stop(): void {
    if (!this.streaming()) {
      return;
    }
    this.endTurn();
    this.stopped.set(true);
    this.reloadShown();
  }

  delete(): Observable<void> {
    const shown = this.conversation();
    if (!shown) {
      return of(undefined);
    }
    return new Observable<void>((subscriber) =>
      this.api.delete(shown.id).subscribe({
        next: () => {
          this.newConversation();
          subscriber.next();
          subscriber.complete();
        },
        error: (error: unknown) => subscriber.error(error),
      }),
    );
  }

  private run(events: Observable<AssistantEvent>, sent: string | null): void {
    this.turn.unsubscribe();
    this.streaming.set(true);
    this.turn = events.subscribe({
      next: (event) => this.apply(event, sent),
      error: (error: unknown) => this.fail(error, sent),
      complete: () => this.endTurn(),
    });
  }

  private apply(event: AssistantEvent, sent: string | null): void {
    switch (event.type) {
      case 'conversation':
        this.conversation.set({
          id: event.id,
          title: event.title,
          projectId: this.context.projectId(),
        });
        this.shownFor = this.context.projectId();
        return;
      case 'running':
        this.running.set({ toolName: event.toolName, arguments: event.arguments });
        return;
      case 'message':
        this.append({ ...emptyMessage(event.id), role: 'ASSISTANT', content: event.content });
        return;
      case 'tool':
        this.running.set(null);
        this.upsert({
          ...emptyMessage(event.id),
          role: 'TOOL',
          toolName: event.toolName,
          toolError: event.error,
          content: event.content,
          confirmation: event.confirmation,
        });
        return;
      case 'confirmation':
        this.upsert({
          ...emptyMessage(event.id),
          role: 'TOOL',
          toolName: event.toolName,
          arguments: event.arguments,
          before: event.before,
          confirmation: 'PENDING',
        });
        return;
      case 'error':
        this.running.set(null);
        this.failed({
          code: event.code,
          resetsAt: event.resetsAt ?? null,
          retry: sent,
          shownId: this.unansweredMessageId(),
        });
        return;
      case 'done':
        this.endTurn();
        return;
    }
  }

  private fail(error: unknown, sent: string | null): void {
    this.endTurn();
    // Refused before anything was stored: the message shown at once goes back to the composer.
    this.messages.update((list) => list.filter((message) => message.id > 0));
    this.failed({ code: apiError(error).code, resetsAt: null, retry: sent });
    this.reloadShown();
  }

  private failed(failure: AssistantFailure): void {
    this.failure.set(failure);
    if (failure.retry && !this.draft()) {
      this.draft.set(failure.retry);
    }
    if (SETTINGS_CODES.has(failure.code)) {
      this.refreshStatus();
    }
  }

  /**
   * The user message the failed turn left unanswered, when it is the last one: the server goes on
   * from it when the same text comes again. After a tool ran it stores a new message instead.
   */
  private unansweredMessageId(): number | undefined {
    const last = this.messages().at(-1);
    return last?.role === 'USER' ? last.id : undefined;
  }

  private endTurn(): void {
    this.turn.unsubscribe();
    this.streaming.set(false);
    this.running.set(null);
  }

  private reloadShown(): void {
    const shown = this.conversation();
    if (shown) {
      this.load.unsubscribe();
      this.load = this.api.get(shown.id).subscribe({
        next: (conversation) => this.show(conversation),
        error: () => undefined,
      });
    }
  }

  private show(conversation: AssistantConversation): void {
    this.conversation.set({
      id: conversation.id,
      title: conversation.title,
      projectId: conversation.projectId,
    });
    this.messages.set(conversation.messages);
  }

  private reset(): void {
    this.load.unsubscribe();
    this.endTurn();
    this.conversation.set(null);
    this.messages.set([]);
    this.failure.set(null);
    this.stopped.set(false);
    this.loadFailed.set(false);
    this.loading.set(false);
  }

  private append(message: AssistantMessage): void {
    this.messages.update((list) => [...list, message]);
  }

  private upsert(message: AssistantMessage): void {
    this.messages.update((list) => {
      const index = list.findIndex((item) => item.id === message.id);
      if (index < 0) {
        return [...list, message];
      }
      const kept = list[index];
      const merged: AssistantMessage = {
        ...kept,
        ...message,
        arguments: message.arguments ?? kept.arguments,
        before: message.before ?? kept.before,
      };
      return list.map((item, i) => (i === index ? merged : item));
    });
  }

  private patch(id: number, change: Partial<AssistantMessage>): void {
    this.messages.update((list) =>
      list.map((message) => (message.id === id ? { ...message, ...change } : message)),
    );
  }
}

function emptyMessage(id: number): AssistantMessage {
  return {
    id,
    role: 'ASSISTANT',
    content: null,
    toolName: null,
    toolError: false,
    arguments: null,
    before: null,
    confirmation: null,
    createdAt: new Date().toISOString(),
  };
}
