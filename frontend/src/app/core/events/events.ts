// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Service, inject, signal } from '@angular/core';
import { Observable, Subject, catchError, filter, map, of, switchMap } from 'rxjs';
import { EventsState, KanopEvent, UserEventType } from '../../model/event';
import { User } from '../../model/user';
import { Auth } from '../auth/auth';
import { ClientId, randomId } from './client-id';
import { StreamConnection, StreamProbe } from './stream-connection';
import { TabMessage, TabMessageBody, isTabMessage } from './tab-message';
import { RESET_EVENT, forProject, forSpace, parseEvent, streamUrl, watchUnion } from './wire';
import { instanceKey } from '../instance-key';

export const EVENTS_LOCK = 'kanop-events';
export const EVENTS_CHANNEL = 'kanop-events';

function sharedConnectionSupported(): boolean {
  return typeof BroadcastChannel !== 'undefined' && typeof navigator.locks?.request === 'function';
}

/**
 * Server-sent events of the signed-in user, one connection per browser (push.md, R.3). Every tab
 * asks for the Web Lock {@link EVENTS_LOCK}; the holder (leader) opens the stream and relays it on
 * {@link EVENTS_CHANNEL}, the others read the channel. The last event id travels with every
 * relayed event, so the tab taking the lock over resumes where the closed leader stopped. Without
 * Web Locks or BroadcastChannel, each tab opens its own stream.
 */
@Service()
export class Events {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  private readonly clientId = inject(ClientId);
  private readonly tab = randomId();

  private readonly incoming = new Subject<KanopEvent>();
  private readonly signedOutEvents = new Subject<void>();
  private readonly connectionState = signal<EventsState>('stopped');

  readonly state = this.connectionState.asReadonly();
  /** The session ended elsewhere: a 401 on the stream or a sign-out in another tab. */
  readonly signedOut: Observable<void> = this.signedOutEvents.asObservable();

  private running = false;
  private hidden = false;
  private userId: number | null = null;
  private channel: BroadcastChannel | null = null;
  private lockRequest: AbortController | null = null;
  private releaseLock: (() => void) | null = null;
  private connection: StreamConnection | null = null;
  private lastEventId: string | null = null;
  private watched: number | null = null;
  private readonly watches = new Map<string, number>();
  private streamWatch = '';

  constructor() {
    const hide = () => this.hide();
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) {
        this.show();
      }
    };
    addEventListener('pagehide', hide);
    addEventListener('pageshow', show);
    inject(DestroyRef).onDestroy(() => {
      removeEventListener('pagehide', hide);
      removeEventListener('pageshow', show);
      this.post({ kind: 'bye', tab: this.tab });
      this.teardown();
    });
  }

  /** Events of a project, optionally of one entity (`story`, `task`...), plus every `reset`. */
  on(projectId: number, entity?: string): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => forProject(event, projectId, entity)));
  }

  /** Events of a documentation space, optionally of one entity, plus every `reset`. */
  onSpace(spaceId: number, entity?: string): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => forSpace(event, spaceId, entity)));
  }

  /** Every `reset`, for what follows the user rather than one project (the bell). */
  onReset(): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => event.type === RESET_EVENT));
  }

  onUser(type: UserEventType): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => event.type === type));
  }

  /** `userId`: the signed-in user, whose own changes made from this tab are skipped. */
  start(userId: number): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.hidden = false;
    this.userId = userId;
    this.join();
  }

  /** Sign-out: every tab stops and the leader closes the stream; the next session starts live. */
  stop(): void {
    if (!this.running) {
      return;
    }
    this.post({ kind: 'close' });
    this.running = false;
    this.hidden = false;
    this.lastEventId = null;
    this.teardown();
  }

  /** The project this tab shows, when it needs `?watch=` (a public project the user is not in). */
  watch(projectId: number | null): void {
    if (projectId === this.watched) {
      return;
    }
    this.watched = projectId;
    this.post({ kind: 'watch', tab: this.tab, projectId });
    this.rewatch();
  }

  private join(): void {
    if (typeof EventSource === 'undefined') {
      return;
    }
    this.connectionState.set('connecting');
    if (!sharedConnectionSupported()) {
      this.lead();
      return;
    }
    this.channel = new BroadcastChannel(instanceKey(EVENTS_CHANNEL));
    this.channel.onmessage = (message: MessageEvent<unknown>) => this.receive(message.data);
    this.post({
      kind: 'hello',
      tab: this.tab,
      clientId: this.clientId.value(),
    });
    if (this.watched !== null) {
      this.post({ kind: 'watch', tab: this.tab, projectId: this.watched });
    }
    const request = new AbortController();
    this.lockRequest = request;
    navigator.locks
      .request(instanceKey(EVENTS_LOCK), { signal: request.signal }, () => {
        if (this.lockRequest !== request) {
          return undefined;
        }
        // Held until this tab stops or hides; closing the tab releases it as well.
        return new Promise<void>((release) => {
          this.releaseLock = release;
          this.lead();
        });
      })
      .catch(() => undefined);
  }

  private lead(): void {
    this.connection = new StreamConnection(
      {
        url: () => {
          const watch = this.watchList();
          this.streamWatch = watch.join(',');
          return streamUrl(watch, this.lastEventId);
        },
        message: (type, data, lastEventId) => this.relay(type, data, lastEventId),
        state: (state) => {
          this.connectionState.set(state);
          this.post({ kind: 'state', state, lastEventId: this.lastEventId });
        },
        unauthorized: () => {
          this.stop();
          this.signedOutEvents.next();
        },
      },
      () => this.probe(),
    );
    this.post({ kind: 'who' });
    this.connection.connect();
  }

  private relay(type: string, data: string, lastEventId: string): void {
    if (lastEventId) {
      this.lastEventId = lastEventId;
    }
    const event = parseEvent(type, data);
    if (!event) {
      return;
    }
    this.post({ kind: 'event', event, lastEventId: this.lastEventId });
    this.deliver(event);
  }

  private receive(data: unknown): void {
    if (!isTabMessage(data) || data.user !== this.userId) {
      return;
    }
    switch (data.kind) {
      case 'hello':
        if (data.clientId === this.clientId.value()) {
          this.post({ kind: 'clientIdTaken', tab: data.tab });
        }
        if (this.connection) {
          this.post({
            kind: 'state',
            state: this.state(),
            lastEventId: this.lastEventId,
          });
        }
        break;
      case 'clientIdTaken':
        if (data.tab === this.tab) {
          this.clientId.renew();
        }
        break;
      case 'who':
        if (this.watched !== null) {
          this.post({ kind: 'watch', tab: this.tab, projectId: this.watched });
        }
        break;
      case 'watch':
        if (data.projectId === null) {
          this.watches.delete(data.tab);
        } else {
          this.watches.set(data.tab, data.projectId);
        }
        this.rewatch();
        break;
      case 'bye':
        this.watches.delete(data.tab);
        this.rewatch();
        break;
      case 'state':
        if (!this.connection) {
          this.connectionState.set(data.state);
          this.lastEventId = data.lastEventId ?? this.lastEventId;
        }
        break;
      case 'event':
        this.lastEventId = data.lastEventId ?? this.lastEventId;
        this.deliver(data.event);
        break;
      case 'close':
        if (this.running) {
          this.running = false;
          this.lastEventId = null;
          this.teardown();
          this.signedOutEvents.next();
        }
        break;
    }
  }

  /** Skips the changes this tab made: its client id, and the signed-in user as their author. */
  private deliver(event: KanopEvent): void {
    const own =
      event.originClientId !== null &&
      event.originClientId === this.clientId.value() &&
      event.actorId === this.userId;
    if (!own) {
      this.incoming.next(event);
    }
  }

  /** The leader reconnects when the union of the watched projects changed. */
  private rewatch(): void {
    if (this.connection && this.watchList().join(',') !== this.streamWatch) {
      this.connection.refresh();
    }
  }

  private watchList(): number[] {
    return watchUnion([this.watched, ...this.watches.values()]);
  }

  /**
   * After a stream error: 401 on `/me` ends the session; push off in the public config stops. A
   * `/me` of another user ends the session too: it changed in another tab, and a new stream would
   * carry that user's events to this tab.
   */
  private probe(): Observable<StreamProbe> {
    return this.http.get<Pick<User, 'id'>>('/api/v1/me', { observe: 'response' }).pipe(
      switchMap((response) =>
        response.body?.id !== this.userId
          ? of<StreamProbe>('signedOut')
          : this.auth.loadConfig().pipe(
              map((config): StreamProbe => (config.pushEnabled === false ? 'disabled' : 'retry')),
              catchError(() => of<StreamProbe>('retry')),
            ),
      ),
      catchError((error: unknown) =>
        of<StreamProbe>(
          error instanceof HttpErrorResponse && error.status === 401 ? 'signedOut' : 'retry',
        ),
      ),
    );
  }

  /** `pagehide`: the page may go to the back-forward cache, so give the lock and stream away. */
  private hide(): void {
    if (!this.running || this.hidden) {
      return;
    }
    this.post({ kind: 'bye', tab: this.tab });
    this.hidden = true;
    this.teardown();
  }

  private show(): void {
    if (this.running && this.hidden) {
      this.hidden = false;
      this.join();
    }
  }

  private post(message: TabMessageBody): void {
    if (this.userId !== null) {
      this.channel?.postMessage({ ...message, user: this.userId } satisfies TabMessage);
    }
  }

  private teardown(): void {
    this.connection?.close();
    this.connection = null;
    this.lockRequest?.abort();
    this.lockRequest = null;
    this.releaseLock?.();
    this.releaseLock = null;
    this.channel?.close();
    this.channel = null;
    this.watches.clear();
    this.streamWatch = '';
    this.connectionState.set('stopped');
  }
}
