// SPDX-License-Identifier: AGPL-3.0-only
import {
  HttpClient,
  HttpDownloadProgressEvent,
  HttpErrorResponse,
  HttpEvent,
  HttpEventType,
  HttpParams,
} from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, catchError, mergeMap, of, throwError } from 'rxjs';
import {
  AssistantConversation,
  AssistantConversationSummary,
  AssistantEvent,
  AssistantMessageRequest,
  AssistantStatus,
} from '../../model/assistant';

const URL = '/api/v1/assistant';
const CONVERSATIONS = `${URL}/conversations`;

@Service()
export class AssistantApi {
  private readonly http = inject(HttpClient);

  status(projectId: number | null): Observable<AssistantStatus> {
    const params = projectId === null ? undefined : new HttpParams().set('projectId', projectId);
    return this.http.get<AssistantStatus>(`${URL}/status`, { params });
  }

  list(): Observable<AssistantConversationSummary[]> {
    return this.http.get<AssistantConversationSummary[]>(CONVERSATIONS);
  }

  get(id: number): Observable<AssistantConversation> {
    return this.http.get<AssistantConversation>(`${CONVERSATIONS}/${id}`);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${CONVERSATIONS}/${id}`);
  }

  /** Starts a conversation; its first event names it. */
  start(request: AssistantMessageRequest): Observable<AssistantEvent> {
    return this.stream(CONVERSATIONS, request);
  }

  send(id: number, request: AssistantMessageRequest): Observable<AssistantEvent> {
    return this.stream(`${CONVERSATIONS}/${id}/messages`, request);
  }

  confirm(id: number, messageId: number): Observable<AssistantEvent> {
    return this.stream(`${CONVERSATIONS}/${id}/confirmations/${messageId}/confirm`, null);
  }

  cancel(id: number, messageId: number): Observable<AssistantEvent> {
    return this.stream(`${CONVERSATIONS}/${id}/confirmations/${messageId}/cancel`, null);
  }

  /**
   * The turn's server-sent events as they arrive, through HttpClient (session cookie, XSRF and
   * interceptors) rather than EventSource, which cannot POST. Unsubscribing aborts the request;
   * the server still finishes the turn and stores it. A refusal before the first event is a plain
   * JSON error, turned back into one so `apiError` reads its code.
   */
  private stream(url: string, body: unknown): Observable<AssistantEvent> {
    const parser = new SseParser();
    return this.http
      .post(url, body, {
        observe: 'events',
        reportProgress: true,
        responseType: 'text',
        headers: { Accept: 'text/event-stream' },
      })
      .pipe(
        mergeMap((event: HttpEvent<string>) => {
          if (event.type === HttpEventType.DownloadProgress) {
            return of(...parser.push((event as HttpDownloadProgressEvent).partialText ?? ''));
          }
          if (event.type === HttpEventType.Response) {
            return of(...parser.push(event.body ?? '', true));
          }
          return of();
        }),
        catchError((error: unknown) => throwError(() => withJsonBody(error))),
      );
  }
}

/** Reads `event:` / `data:` blocks from the growing text of the answer. */
export class SseParser {
  private read = 0;

  /** `text` is the whole answer so far; returns the events completed since the last call. */
  push(text: string, end = false): AssistantEvent[] {
    const events: AssistantEvent[] = [];
    let start = this.read;
    const boundary = /\r?\n\r?\n/g;
    for (;;) {
      boundary.lastIndex = start;
      const found = boundary.exec(text);
      if (!found) {
        break;
      }
      const event = parseBlock(text.slice(start, found.index));
      if (event) {
        events.push(event);
      }
      start = found.index + found[0].length;
    }
    if (end && start < text.length) {
      const event = parseBlock(text.slice(start));
      if (event) {
        events.push(event);
      }
      start = text.length;
    }
    this.read = start;
    return events;
  }
}

function parseBlock(block: string): AssistantEvent | null {
  let name = 'message';
  const data: string[] = [];
  for (const line of block.replace(/\r/g, '').split('\n')) {
    if (line.startsWith('event:')) {
      name = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      data.push(line.slice(5).replace(/^ /, ''));
    }
  }
  if (data.length === 0) {
    return null;
  }
  try {
    return { ...(JSON.parse(data.join('\n')) as object), type: name } as AssistantEvent;
  } catch {
    return null;
  }
}

function withJsonBody(error: unknown): unknown {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== 'string') {
    return error;
  }
  try {
    return new HttpErrorResponse({
      error: JSON.parse(error.error) as unknown,
      headers: error.headers,
      status: error.status,
      statusText: error.statusText,
      url: error.url ?? undefined,
    });
  } catch {
    return error;
  }
}
