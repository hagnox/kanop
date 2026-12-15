// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../core/events/testing';
import { Comment } from '../../model/comment';
import { CommentThread } from './comment-thread';

const listUrl = '/api/v1/projects/5/stories/10/comments';

function comment(overrides: Partial<Comment> = {}): Comment {
  return {
    id: 1,
    targetType: 'STORY',
    targetId: 10,
    body: 'First line\nsecond line',
    author: { id: 3, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' },
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    editedAt: null,
    canEdit: true,
    canDelete: true,
    ...overrides,
  };
}

describe('CommentThread', () => {
  let fixture: ComponentFixture<CommentThread>;
  let http: HttpTestingController;
  let counts: number[];
  let events: FakeEvents;
  const confirm = vi.fn();
  const notify = vi.fn(() => of(undefined));

  const el = <T extends HTMLElement = HTMLElement>(testId: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  async function render(writable = true): Promise<void> {
    fixture = TestBed.createComponent(CommentThread);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('target', { type: 'STORY', id: 10 });
    fixture.componentRef.setInput('writable', writable);
    counts = [];
    fixture.componentInstance.countChange.subscribe((count) => counts.push(count));
    await fixture.whenStable();
  }

  async function renderWith(comments: Comment[], writable = true): Promise<void> {
    await render(writable);
    http.expectOne(listUrl).flush(comments);
    await fixture.whenStable();
  }

  async function type(testId: string, value: string): Promise<void> {
    const input = el<HTMLTextAreaElement>(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    confirm.mockReset();
    notify.mockClear();
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        CommentThread,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { STORY_NOT_FOUND: 'Story gone', COMMENT_NOT_FOUND: 'Comment gone' },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows a skeleton while loading, then the list with the count', async () => {
    await render();
    expect(el('kn-comment-thread-loading')).toBeTruthy();
    expect(el('kn-comment-thread-title')?.textContent?.trim()).toBe('comments.title');
    http
      .expectOne(listUrl)
      .flush([comment(), comment({ id: 2, editedAt: '2026-11-07T10:00:00Z' })]);
    await fixture.whenStable();
    expect(el('kn-comment-thread-loading')).toBeNull();
    expect(el('kn-comment-thread-title')?.textContent?.trim()).toBe('comments.titleCount');
    expect(el('kn-comment-1-author')?.textContent?.trim()).toBe('Ada Lovelace');
    expect(el('kn-comment-1-body')?.textContent).toBe('First line\nsecond line');
    expect(el('kn-comment-1-date')?.textContent).toContain('5 minutes ago');
    expect(el('kn-comment-1-edited')).toBeNull();
    expect(el('kn-comment-2-edited')).toBeTruthy();
    expect(counts).toEqual([2]);
  });

  it('turns http(s) addresses into links and keeps the rest as text', async () => {
    const text = ['See https://example.com/a.', '<b>not html</b>'].join('\n');
    await renderWith([comment({ body: text })]);
    const body = el('kn-comment-1-body')!;
    const link = body.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://example.com/a');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(body.textContent).toBe(text);
    expect(body.querySelector('b')).toBeNull();
  });

  it('names each actions menu after its comment', async () => {
    await renderWith([comment(), comment({ id: 2 })]);
    const label = el('kn-comment-1-menu')!.getAttribute('aria-label');
    expect(label).toBe('comments.actionsFor');
    expect(el('kn-comment-1-author')!.hasAttribute('tuiHintOverflow')).toBe(true);
  });

  it('says how far a comment goes past the limit and refuses to send it', async () => {
    await renderWith([]);
    await type('kn-comment-thread-input', 'x'.repeat(5003));
    expect(el('kn-comment-thread-input-error')?.textContent).toContain('comments.tooLong');
    expect(el<HTMLButtonElement>('kn-comment-thread-submit-button')!.disabled).toBe(true);
    await type('kn-comment-thread-input', 'x'.repeat(5000));
    expect(el('kn-comment-thread-input-error')?.textContent?.trim()).toBeFalsy();
  });

  it('offers no one-click clear button on the composer', async () => {
    await renderWith([]);
    await type('kn-comment-thread-input', 'Draft');
    const form = el('kn-comment-thread-form')!;
    expect(form.querySelector('tui-textfield button')).toBeNull();
  });

  it('uses the heading level the host asks for', async () => {
    await renderWith([]);
    expect(el('kn-comment-thread-title')?.tagName).toBe('H3');
    fixture.componentRef.setInput('headingLevel', 4);
    await fixture.whenStable();
    expect(el('kn-comment-thread-title')?.tagName).toBe('H4');
  });

  it('shows the empty state and the error state with retry', async () => {
    await renderWith([]);
    expect(el('kn-comment-thread-empty')).toBeTruthy();
    expect(counts).toEqual([0]);

    await render();
    http.expectOne(listUrl).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el('kn-comment-thread-error')).toBeTruthy();
    el('kn-comment-thread-retry-button')!.click();
    http.expectOne(listUrl).flush([comment()]);
    await fixture.whenStable();
    expect(el('kn-comment-1')).toBeTruthy();
    expect(document.activeElement).toBe(el('kn-comment-thread-title'));
  });

  it('posts a trimmed comment, appends it and reports the new count', async () => {
    await renderWith([]);
    const submit = el<HTMLButtonElement>('kn-comment-thread-submit-button')!;
    expect(submit.disabled).toBe(true);
    await type('kn-comment-thread-input', '   ');
    expect(submit.disabled).toBe(true);
    await type('kn-comment-thread-input', '  Hello  ');
    expect(submit.disabled).toBe(false);
    expect(fixture.componentInstance.dirty()).toBe(true);
    submit.click();
    const post = http.expectOne(listUrl);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ body: 'Hello' });
    post.flush(comment({ id: 9, body: 'Hello' }));
    await fixture.whenStable();
    expect(el('kn-comment-9-body')?.textContent).toBe('Hello');
    expect(el<HTMLTextAreaElement>('kn-comment-thread-input')!.value).toBe('');
    expect(fixture.componentInstance.dirty()).toBe(false);
    expect(counts).toEqual([0, 1]);
    expect(notify).toHaveBeenCalledWith('comments.saved', { appearance: 'positive' });
  });

  it('submits with Ctrl+Enter', async () => {
    await renderWith([]);
    await type('kn-comment-thread-input', 'Quick');
    el('kn-comment-thread-input')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    http.expectOne({ method: 'POST', url: listUrl }).flush(comment({ id: 4, body: 'Quick' }));
    await fixture.whenStable();
    expect(el('kn-comment-4')).toBeTruthy();
  });

  it('notifies the translated code when posting fails', async () => {
    await renderWith([]);
    await type('kn-comment-thread-input', 'Hi');
    el('kn-comment-thread-submit-button')!.click();
    http
      .expectOne({ method: 'POST', url: listUrl })
      .flush({ code: 'STORY_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith('Story gone', { appearance: 'negative' });
    expect(el<HTMLTextAreaElement>('kn-comment-thread-input')!.value).toBe('Hi');
  });

  it('hides the composer and the menus when not writable', async () => {
    await renderWith([comment()], false);
    expect(el('kn-comment-thread-input')).toBeNull();
    expect(el('kn-comment-thread-readonly')?.textContent?.trim()).toBe('comments.readOnly');
    expect(el('kn-comment-1-menu')).toBeNull();
  });

  it('offers no menu on comments the user may neither edit nor delete', async () => {
    await renderWith([comment({ canEdit: false, canDelete: false })]);
    expect(el('kn-comment-1-menu')).toBeNull();
  });

  it('edits a comment inline and replaces it with the saved version', async () => {
    await renderWith([comment()]);
    fixture.componentInstance['startEdit'](comment());
    await fixture.whenStable();
    const input = el<HTMLTextAreaElement>('kn-comment-1-edit-input')!;
    expect(input.value).toBe('First line\nsecond line');
    expect(fixture.componentInstance.dirty()).toBe(false);
    await type('kn-comment-1-edit-input', 'Changed');
    expect(fixture.componentInstance.dirty()).toBe(true);
    el('kn-comment-1-save-button')!.click();
    const put = http.expectOne('/api/v1/projects/5/comments/1');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ body: 'Changed' });
    put.flush(comment({ body: 'Changed', editedAt: new Date().toISOString() }));
    await fixture.whenStable();
    expect(el('kn-comment-1-edit-input')).toBeNull();
    expect(el('kn-comment-1-body')?.textContent).toBe('Changed');
    expect(el('kn-comment-1-edited')).toBeTruthy();
    expect(notify).toHaveBeenCalledWith('comments.updated', { appearance: 'positive' });
  });

  it('cancels an inline edit without a request', async () => {
    await renderWith([comment()]);
    fixture.componentInstance['startEdit'](comment());
    await fixture.whenStable();
    el('kn-comment-1-cancel-button')!.click();
    await fixture.whenStable();
    expect(el('kn-comment-1-edit-input')).toBeNull();
    expect(el('kn-comment-1-body')).toBeTruthy();
  });

  it('asks before dropping a dirty edit for another one', async () => {
    const second = comment({ id: 2, body: 'Other' });
    await renderWith([comment(), second]);
    fixture.componentInstance['startEdit'](comment());
    await fixture.whenStable();
    await type('kn-comment-1-edit-input', 'Changed');
    confirm.mockReturnValue(of(false));
    fixture.componentInstance['startEdit'](second);
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(el('kn-comment-1-edit-input')).toBeTruthy();
    expect(el('kn-comment-2-edit-input')).toBeNull();
  });

  it('deletes after a named destructive confirmation', async () => {
    await renderWith([comment(), comment({ id: 2 })]);
    confirm.mockReturnValue(of(true));
    fixture.componentInstance['remove'](comment());
    expect(confirm).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        label: 'comments.confirmDelete.title',
        data: expect.objectContaining({
          yes: 'comments.confirmDelete.yes',
          appearance: 'primary-destructive',
        }),
      }),
    );
    const del = http.expectOne('/api/v1/projects/5/comments/1');
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(el('kn-comment-1')).toBeNull();
    expect(el('kn-comment-2')).toBeTruthy();
    expect(counts).toEqual([2, 1]);
    expect(notify).toHaveBeenCalledWith('comments.deleted', { appearance: 'positive' });
  });

  it('does not delete when the confirmation is declined', async () => {
    await renderWith([comment()]);
    confirm.mockReturnValue(of(false));
    fixture.componentInstance['remove'](comment());
    http.expectNone('/api/v1/projects/5/comments/1');
    expect(el('kn-comment-1')).toBeTruthy();
  });

  it('reloads the list when the comment is gone', async () => {
    await renderWith([comment()]);
    confirm.mockReturnValue(of(true));
    fixture.componentInstance['remove'](comment());
    http
      .expectOne('/api/v1/projects/5/comments/1')
      .flush({ code: 'COMMENT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    expect(notify).toHaveBeenCalledWith('Comment gone', { appearance: 'negative' });
    http.expectOne(listUrl).flush([]);
    await fixture.whenStable();
    expect(el('kn-comment-thread-empty')).toBeTruthy();
  });

  it('reloads when the target changes', async () => {
    await renderWith([comment()]);
    fixture.componentRef.setInput('target', { type: 'TASK', id: 11 });
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/tasks/11/comments').flush([]);
    await fixture.whenStable();
    expect(el('kn-comment-thread-empty')).toBeTruthy();
  });

  it('hides the count while there is no comment', async () => {
    await renderWith([]);
    expect(el('kn-comment-thread-title')?.textContent?.trim()).toBe('comments.title');
  });

  it('disables the composer while the list failed to load', async () => {
    await render();
    http.expectOne(listUrl).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el<HTMLTextAreaElement>('kn-comment-thread-input')!.disabled).toBe(true);
    el('kn-comment-thread-retry-button')!.click();
    http.expectOne(listUrl).flush([]);
    await fixture.whenStable();
    expect(el<HTMLTextAreaElement>('kn-comment-thread-input')!.disabled).toBe(false);
  });

  it('names the own comment in the delete confirmation', async () => {
    TestBed.inject(Auth).me.set({
      id: 3,
      username: 'ada',
      email: 'ada@x.io',
      firstName: 'Ada',
      lastName: 'Lovelace',
      admin: false,
    });
    await renderWith([comment()]);
    confirm.mockReturnValue(of(false));
    fixture.componentInstance['remove'](comment());
    expect(confirm).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ label: 'comments.confirmDelete.titleOwn' }),
    );
  });

  it('cancels only the inline edit on Escape', async () => {
    await renderWith([comment()]);
    fixture.componentInstance['startEdit'](comment());
    await fixture.whenStable();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const outer = vi.fn();
    (fixture.nativeElement as HTMLElement).addEventListener('keydown', outer);
    el('kn-comment-1-edit-input')!.dispatchEvent(escape);
    await fixture.whenStable();
    expect(el('kn-comment-1-edit-input')).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    expect(escape.defaultPrevented).toBe(true);
  });

  it('lets a host drop a dirty edit before saving its own form', async () => {
    await renderWith([comment()]);
    const thread = fixture.componentInstance;
    const answers: boolean[] = [];
    thread.confirmDiscardEdit().subscribe((ok) => answers.push(ok));
    expect(answers).toEqual([true]);
    expect(confirm).not.toHaveBeenCalled();

    thread['startEdit'](comment());
    await fixture.whenStable();
    await type('kn-comment-1-edit-input', 'Changed');
    expect(thread.editDirty()).toBe(true);
    confirm.mockReturnValue(of(true));
    thread.confirmDiscardEdit().subscribe((ok) => answers.push(ok));
    await fixture.whenStable();
    expect(answers).toEqual([true, true]);
    expect(thread.editDirty()).toBe(false);
    expect(el('kn-comment-1-edit-input')).toBeNull();
  });

  it('asks before dropping a dirty inline edit on Escape', async () => {
    await renderWith([comment()]);
    fixture.componentInstance['startEdit'](comment());
    await fixture.whenStable();
    await type('kn-comment-1-edit-input', 'Changed');
    confirm.mockReturnValue(of(false));
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    el('kn-comment-1-edit-input')!.dispatchEvent(escape);
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(el('kn-comment-1-edit-input')).toBeTruthy();

    confirm.mockReturnValue(of(true));
    el('kn-comment-1-edit-input')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    expect(el('kn-comment-1-edit-input')).toBeNull();
  });

  describe('focus after the delete confirmation', () => {
    let dialog: HTMLElement;
    const frames = () => new Promise((resolve) => setTimeout(resolve, 60));

    async function deleteThroughConfirm(): Promise<void> {
      confirm.mockImplementation(() => {
        dialog = document.createElement('tui-dialog');
        const yes = document.createElement('button');
        dialog.append(yes);
        document.body.append(dialog);
        yes.focus();
        return of(true);
      });
      await renderWith([comment()]);
      fixture.componentInstance['remove'](comment());
      http
        .expectOne('/api/v1/projects/5/comments/1')
        .flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
      await frames();
    }

    afterEach(() => dialog?.remove());

    it('waits for the confirm to leave, then focuses the composer', async () => {
      await deleteThroughConfirm();
      expect(document.activeElement).not.toBe(el('kn-comment-thread-input'));
      dialog.remove();
      await frames();
      expect(document.activeElement).toBe(el('kn-comment-thread-input'));
    });

    it('does not steal focus the user moved elsewhere', async () => {
      await deleteThroughConfirm();
      const elsewhere = document.createElement('button');
      document.body.append(elsewhere);
      elsewhere.focus();
      dialog.remove();
      await frames();
      expect(document.activeElement).toBe(elsewhere);
      elsewhere.remove();
    });

    it('stops the loop when the thread is destroyed', async () => {
      const cancel = vi.spyOn(window, 'cancelAnimationFrame');
      await deleteThroughConfirm();
      fixture.destroy();
      expect(cancel).toHaveBeenCalled();
      dialog.remove();
      await frames();
      expect(document.activeElement).toBe(document.body);
      cancel.mockRestore();
    });
  });

  describe('changes made elsewhere', () => {
    const commentEvent = (type: string, id: number, item: Comment | null) =>
      kanopEvent<Comment>(type, { projectId: 5, id, item, actorId: 3 });
    const listed = () =>
      Array.from(
        el('kn-comment-thread-list')?.querySelectorAll<HTMLElement>(':scope > li') ?? [],
        (item) => item.dataset['testid'],
      );

    async function emit(event: ReturnType<typeof kanopEvent>) {
      events.emit(event);
      await fixture.whenStable();
    }

    it('adds, updates and removes the comments of this item, oldest first', async () => {
      const first = comment({ id: 1, createdAt: '2026-11-14T10:00:00Z' });
      await renderWith([first]);
      const earlier = comment({ id: 4, createdAt: '2026-11-14T09:00:00Z', canEdit: false });
      await emit(commentEvent('comment.created', 4, earlier));
      await emit(
        commentEvent('comment.created', 5, comment({ id: 5, targetId: 11, body: 'Elsewhere' })),
      );
      expect(listed()).toEqual(['kn-comment-4', 'kn-comment-1']);
      expect(counts.at(-1)).toBe(2);

      await emit(commentEvent('comment.updated', 4, { ...earlier, body: 'Edited by Ada' }));
      expect(el('kn-comment-4-body')?.textContent).toContain('Edited by Ada');

      await emit(commentEvent('comment.deleted', 1, null));
      expect(listed()).toEqual(['kn-comment-4']);
      expect(counts.at(-1)).toBe(1);
    });

    it('ends an edit with a notice when the comment is deleted elsewhere', async () => {
      const mine = comment({ id: 1 });
      await renderWith([mine]);
      (fixture.componentInstance as unknown as { startEdit(c: Comment): void }).startEdit(mine);
      await fixture.whenStable();
      expect(el('kn-comment-1-edit-input')).toBeTruthy();
      await emit(commentEvent('comment.deleted', 1, null));
      expect(el('kn-comment-1-edit-input')).toBeNull();
      expect(notify).toHaveBeenCalledWith('live.commentDeleted', { appearance: 'warning' });
    });

    it('reads the comments again after a reset', async () => {
      await renderWith([comment({ id: 1 })]);
      await emit(kanopEvent('reset'));
      http.expectOne(listUrl).flush([comment({ id: 1 }), comment({ id: 2 })]);
      await fixture.whenStable();
      expect(listed()).toEqual(['kn-comment-1', 'kn-comment-2']);
    });
  });
});
