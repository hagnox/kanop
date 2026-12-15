// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AssistantEvent } from '../../model/assistant';
import { apiError } from '../api-error';
import { AssistantApi, SseParser } from './assistant-api';

describe('SseParser', () => {
  it('returns the events completed so far, then the rest of the growing text', () => {
    const parser = new SseParser();
    const first = 'event:conversation\ndata:{"id":4,"title":"Hi"}\n\nevent:mess';
    expect(parser.push(first)).toEqual([{ type: 'conversation', id: 4, title: 'Hi' }]);
    const more = `${first}age\ndata:{"id":9,"content":"a\\nb"}\n\n`;
    expect(parser.push(more)).toEqual([{ type: 'message', id: 9, content: 'a\nb' }]);
    expect(parser.push(more)).toEqual([]);
  });

  it('reads the last block at the end even without its blank line, and skips broken ones', () => {
    const parser = new SseParser();
    const text =
      'event:tool\ndata:{oops\n\nevent:done\r\ndata: {"conversationId":4,"waiting":false}';
    expect(parser.push(text)).toEqual([]);
    expect(parser.push(text, true)).toEqual([{ type: 'done', conversationId: 4, waiting: false }]);
  });

  it('splits events on blank lines written with CRLF too', () => {
    const parser = new SseParser();
    const text =
      'event:message\r\ndata:{"id":1,"content":"a"}\r\n\r\nevent:done\r\ndata:{"conversationId":4,"waiting":false}\r\n\r\n';
    expect(parser.push(text)).toEqual([
      { type: 'message', id: 1, content: 'a' },
      { type: 'done', conversationId: 4, waiting: false },
    ]);
  });
});

describe('AssistantApi', () => {
  let api: AssistantApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AssistantApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the status for the page project', () => {
    api.status(5).subscribe();
    expect(http.expectOne('/api/v1/assistant/status?projectId=5').request.method).toBe('GET');
    api.status(null).subscribe();
    http.expectOne('/api/v1/assistant/status');
  });

  it('streams the events of a message as text/event-stream', () => {
    const events: AssistantEvent[] = [];
    api
      .send(4, { content: 'Hi', projectId: 5, sprintId: null })
      .subscribe((event) => events.push(event));
    const request = http.expectOne('/api/v1/assistant/conversations/4/messages');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Accept')).toBe('text/event-stream');
    expect(request.request.body).toEqual({ content: 'Hi', projectId: 5, sprintId: null });
    request.flush(
      'event:message\ndata:{"id":7,"content":"Hello"}\n\nevent:done\ndata:{"conversationId":4,"waiting":false}\n\n',
    );
    expect(events.map((event) => event.type)).toEqual(['message', 'done']);
  });

  it('gives a refusal before the first event its JSON code back', () => {
    let error: unknown;
    api
      .start({ content: 'Hi', projectId: 5, sprintId: null })
      .subscribe({ error: (e) => (error = e) });
    http
      .expectOne('/api/v1/assistant/conversations')
      .flush('{"code":"ASSISTANT_PROJECT_NOT_ALLOWED"}', { status: 403, statusText: 'Forbidden' });
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(apiError(error).code).toBe('ASSISTANT_PROJECT_NOT_ALLOWED');
  });

  it('confirms and cancels a change by its message', () => {
    api.confirm(4, 11).subscribe();
    http.expectOne('/api/v1/assistant/conversations/4/confirmations/11/confirm').flush('');
    api.cancel(4, 11).subscribe();
    http.expectOne('/api/v1/assistant/conversations/4/confirmations/11/cancel').flush('');
  });
});
