// SPDX-License-Identifier: AGPL-3.0-only
import { Observable, Subscription } from 'rxjs';
import { EventsState } from '../../model/event';
import { backoffDelay } from './backoff';
import { appUrl } from '../app-url';
import { EVENT_TYPES } from './wire';

/** What the leader learns after a stream error: the session is over, push is off, or try again. */
export type StreamProbe = 'signedOut' | 'disabled' | 'retry';

/**
 * Failures in a row without an `open` after which the stream stays closed: with the backoff, one
 * to two and a half minutes of retries.
 */
export const MAX_FAILURES = 10;

export interface StreamHandlers {
  /** The URL of the next connection (watch list and last event id at that time). */
  url(): string;
  message(type: string, data: string, lastEventId: string): void;
  state(state: EventsState): void;
  /** The session is gone: the stream stays closed. */
  unauthorized(): void;
}

/**
 * The `EventSource` of the leader tab. Every error closes it and reconnects with backoff and a new
 * `EventSource` carrying the last event id in the URL, instead of the browser's fixed-delay retry:
 * the browser hides the status of a refused connection, so each error first asks `probe` whether
 * the session expired (401) or push is off (the 204 of the kill switch) before trying again. Push
 * off, or {@link MAX_FAILURES} failures without an `open`, leave it closed (`stopped`) until the
 * next leader or the next start.
 */
export class StreamConnection {
  private source: EventSource | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private check: Subscription | null = null;
  private failures = 0;
  private idle = false;

  constructor(
    private readonly handlers: StreamHandlers,
    private readonly probe: () => Observable<StreamProbe>,
  ) {}

  /** Opens now, closing the current connection first. */
  connect(): void {
    this.close();
    this.idle = false;
    this.handlers.state(this.failures === 0 ? 'connecting' : 'retrying');
    const source = new EventSource(appUrl(this.handlers.url()), {
      withCredentials: true,
    });
    const relay = (event: MessageEvent<string>) =>
      this.handlers.message(event.type, event.data, event.lastEventId);
    source.onopen = () => {
      this.failures = 0;
      this.handlers.state('open');
    };
    source.onmessage = relay;
    for (const type of EVENT_TYPES) {
      source.addEventListener(type, relay);
    }
    source.onerror = () => this.failed();
    this.source = source;
  }

  /** The watch list changed: reconnects at once, unless the stream gave up. */
  refresh(): void {
    if (!this.idle) {
      this.connect();
    }
  }

  close(): void {
    this.source?.close();
    this.source = null;
    this.check?.unsubscribe();
    this.check = null;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private failed(): void {
    this.close();
    this.handlers.state('retrying');
    this.check = this.probe().subscribe((probe) => {
      if (probe === 'signedOut') {
        this.handlers.unauthorized();
      } else if (probe === 'disabled' || ++this.failures >= MAX_FAILURES) {
        this.idle = true;
        this.handlers.state('stopped');
      } else {
        this.timer = setTimeout(
          () => {
            this.timer = null;
            this.connect();
          },
          backoffDelay(this.failures - 1),
        );
      }
    });
  }
}
