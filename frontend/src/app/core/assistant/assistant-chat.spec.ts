// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Project } from '../../model/project';
import {
  AssistantConversation,
  AssistantConversationSummary,
  AssistantEvent,
  AssistantStatus,
} from '../../model/assistant';
import { ProjectContext } from '../project/project-context';
import { AssistantApi } from './assistant-api';
import { AssistantChat } from './assistant-chat';
import { AssistantContext } from './assistant-context';

const STATUS: AssistantStatus = {
  enabled: true,
  projectAllowed: true,
  capReached: false,
  resetsAt: null,
};

function conversation(id: number, projectId: number | null): AssistantConversation {
  return {
    id,
    title: `Conversation ${id}`,
    projectId,
    sprintId: null,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    messages: [
      {
        id: 1,
        role: 'USER',
        content: 'Hello',
        toolName: null,
        toolError: false,
        arguments: null,
        before: null,
        confirmation: null,
        createdAt: '2026-12-01T10:00:00Z',
      },
    ],
  };
}

describe('AssistantChat', () => {
  let chat: AssistantChat;
  let turn: Subject<AssistantEvent>;
  let list: AssistantConversationSummary[];
  const api = {
    status: vi.fn((): Observable<AssistantStatus> => of(STATUS)),
    list: vi.fn(() => of(list)),
    get: vi.fn((id: number) => of(conversation(id, 5))),
    delete: vi.fn(() => of(undefined)),
    start: vi.fn(() => turn.asObservable()),
    send: vi.fn(() => turn.asObservable()),
    confirm: vi.fn(() => turn.asObservable()),
    cancel: vi.fn(() => turn.asObservable()),
  };

  function openProject(id: number | null): void {
    TestBed.inject(ProjectContext).project.set(
      id === null ? null : ({ id, name: `P${id}` } as Project),
    );
    TestBed.tick();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    turn = new Subject<AssistantEvent>();
    list = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: AssistantApi, useValue: api },
        { provide: ProjectContext, useValue: { project: signal<Project | null>(null) } },
      ],
    });
    chat = TestBed.inject(AssistantChat);
    TestBed.tick();
  });

  it('reads the status for the page project, again when the project changes', () => {
    expect(api.status).toHaveBeenLastCalledWith(null);
    openProject(5);
    expect(api.status).toHaveBeenLastCalledWith(5);
    expect(chat.status()).toEqual(STATUS);
  });

  it('shows the latest conversation of the page project, or none', () => {
    list = [
      { id: 8, title: 'Other', projectId: 6, createdAt: '', updatedAt: '' },
      { id: 3, title: 'Here', projectId: 5, createdAt: '', updatedAt: '' },
    ];
    openProject(5);
    chat.syncWithContext();
    expect(api.get).toHaveBeenCalledWith(3);
    expect(chat.conversation()?.id).toBe(3);
    expect(chat.messages()).toHaveLength(1);
    chat.syncWithContext();
    expect(api.list).toHaveBeenCalledTimes(1);
    openProject(7);
    chat.syncWithContext();
    expect(chat.conversation()).toBeNull();
    expect(chat.messages()).toEqual([]);
  });

  it('starts a conversation with the page context and shows the turn as it comes', () => {
    openProject(5);
    TestBed.inject(AssistantContext).pageSprint.set({ id: 12, name: 'Sprint 12' });
    chat.syncWithContext();
    chat.draft.set('  Which stories?  ');
    chat.send();
    expect(api.start).toHaveBeenCalledWith({
      content: 'Which stories?',
      projectId: 5,
      sprintId: 12,
    });
    expect(chat.draft()).toBe('');
    expect(chat.streaming()).toBe(true);
    expect(chat.messages().map((message) => message.role)).toEqual(['USER']);

    turn.next({ type: 'conversation', id: 4, title: 'Which stories?' });
    turn.next({ type: 'running', toolName: 'get_sprint', arguments: { sprintId: 12 } });
    expect(chat.running()?.toolName).toBe('get_sprint');
    turn.next({
      type: 'tool',
      id: 10,
      toolName: 'get_sprint',
      error: false,
      confirmation: null,
      content: '{}',
    });
    expect(chat.running()).toBeNull();
    turn.next({ type: 'message', id: 11, content: 'Two stories.' });
    turn.next({ type: 'done', conversationId: 4, waiting: false });
    expect(chat.streaming()).toBe(false);
    expect(chat.conversation()).toEqual({ id: 4, title: 'Which stories?', projectId: 5 });
    expect(chat.messages().map((message) => message.role)).toEqual(['USER', 'TOOL', 'ASSISTANT']);
  });

  it('keeps a change waiting, then shows it confirmed in place', () => {
    openProject(5);
    chat.syncWithContext();
    chat.draft.set('Plan it');
    chat.send();
    turn.next({ type: 'conversation', id: 4, title: 'Plan it' });
    turn.next({
      type: 'confirmation',
      id: 20,
      toolName: 'plan_story',
      arguments: { projectId: 5, storyId: 3, sprintId: 12 },
      before: '{"id":3,"name":"Login","sprintId":null}',
    });
    turn.next({ type: 'done', conversationId: 4, waiting: true });
    expect(chat.waiting()).toBe(true);

    turn = new Subject<AssistantEvent>();
    chat.confirm(20);
    expect(api.confirm).toHaveBeenCalledWith(4, 20);
    expect(chat.messages().at(-1)?.confirmation).toBe('RUNNING');
    turn.next({
      type: 'tool',
      id: 20,
      toolName: 'plan_story',
      error: false,
      confirmation: 'CONFIRMED',
      content: 'ok',
    });
    const change = chat.messages().find((message) => message.id === 20)!;
    expect(change.confirmation).toBe('CONFIRMED');
    expect(change.arguments).toEqual({ projectId: 5, storyId: 3, sprintId: 12 });
    expect(chat.waiting()).toBe(false);
  });

  it('shows the changes still waiting as cancelled once a new message is sent, as the server does', () => {
    openProject(5);
    chat.syncWithContext();
    chat.draft.set('Plan it');
    chat.send();
    turn.next({ type: 'conversation', id: 4, title: 'Plan it' });
    turn.next({
      type: 'confirmation',
      id: 20,
      toolName: 'plan_story',
      arguments: { projectId: 5, storyId: 3 },
      before: null,
    });
    turn.next({ type: 'done', conversationId: 4, waiting: true });
    turn = new Subject<AssistantEvent>();
    chat.draft.set('No, leave it');
    chat.send();
    expect(chat.messages().find((message) => message.id === 20)?.confirmation).toBe('CANCELLED');
    expect(chat.waiting()).toBe(false);
  });

  it('gives the text back to the composer when the message is refused before anything is stored', () => {
    api.start.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({ status: 403, error: { code: 'ASSISTANT_PROJECT_NOT_ALLOWED' } }),
      ),
    );
    openProject(5);
    chat.syncWithContext();
    api.status.mockClear();
    chat.draft.set('Hello');
    chat.send();
    expect(chat.messages()).toEqual([]);
    expect(chat.draft()).toBe('Hello');
    expect(chat.failure()).toEqual({
      code: 'ASSISTANT_PROJECT_NOT_ALLOWED',
      resetsAt: null,
      retry: 'Hello',
    });
    expect(chat.streaming()).toBe(false);
    expect(api.status).toHaveBeenCalled();
  });

  it('keeps the text after a provider failure and sends it again on retry', () => {
    openProject(5);
    chat.syncWithContext();
    chat.draft.set('Hello');
    chat.send();
    turn.next({ type: 'conversation', id: 4, title: 'Hello' });
    turn.next({ type: 'error', code: 'ASSISTANT_PROVIDER_FAILED', message: 'down' });
    turn.complete();
    expect(chat.failure()?.retry).toBe('Hello');
    expect(chat.draft()).toBe('Hello');
    turn = new Subject<AssistantEvent>();
    chat.retry();
    expect(api.send).toHaveBeenCalledWith(4, { content: 'Hello', projectId: 5, sprintId: null });
    expect(chat.failure()).toBeNull();
    expect(chat.messages().filter((message) => message.role === 'USER')).toHaveLength(1);
  });

  it('keeps the failed message when a tool ran before the failure, as the server stores a new one', () => {
    openProject(5);
    chat.syncWithContext();
    chat.draft.set('Hello');
    chat.send();
    turn.next({ type: 'conversation', id: 4, title: 'Hello' });
    turn.next({
      type: 'tool',
      id: 30,
      toolName: 'list_stories',
      error: false,
      confirmation: null,
      content: '[]',
    });
    turn.next({ type: 'error', code: 'ASSISTANT_PROVIDER_FAILED', message: 'down' });
    turn.complete();
    turn = new Subject<AssistantEvent>();
    chat.retry();
    expect(chat.messages().filter((message) => message.role === 'USER')).toHaveLength(2);
  });

  it('sends the failed text with Enter in its place too', () => {
    openProject(5);
    chat.syncWithContext();
    chat.draft.set('Hello');
    chat.send();
    turn.next({ type: 'conversation', id: 4, title: 'Hello' });
    turn.next({ type: 'error', code: 'ASSISTANT_PROVIDER_FAILED', message: 'down' });
    turn.complete();
    turn = new Subject<AssistantEvent>();
    chat.send();
    expect(chat.messages().filter((message) => message.role === 'USER')).toHaveLength(1);
  });

  it('stops showing the turn and reads what the server stored', () => {
    openProject(5);
    chat.syncWithContext();
    chat.draft.set('Hello');
    chat.send();
    turn.next({ type: 'conversation', id: 4, title: 'Hello' });
    chat.stop();
    expect(chat.stopped()).toBe(true);
    expect(chat.streaming()).toBe(false);
    expect(turn.observed).toBe(false);
    expect(api.get).toHaveBeenCalledWith(4);
  });

  it('forgets the conversation once deleted', () => {
    list = [{ id: 3, title: 'Here', projectId: 5, createdAt: '', updatedAt: '' }];
    openProject(5);
    chat.syncWithContext();
    chat.delete().subscribe();
    expect(api.delete).toHaveBeenCalledWith(3);
    expect(chat.conversation()).toBeNull();
    expect(chat.messages()).toEqual([]);
  });
});
