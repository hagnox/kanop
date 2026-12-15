// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiHint,
  TuiLabel,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiSkeleton, TuiTextarea } from '@taiga-ui/kit';
import { Observable, map, of, startWith, tap } from 'rxjs';
import { apiError, errorMessage } from '../../core/api-error';
import { CommentApi } from '../../core/comments/comment-api';
import { confirmAction } from '../../core/confirm';
import { DocTarget, spaceTarget } from '../../core/docs/doc-target';
import { onProjectEvents, onSpaceEvents } from '../../core/events/live-events';
import { applyChange } from '../../core/events/live-order';
import { RESET_EVENT } from '../../core/events/wire';
import { restoreFocus } from '../../core/focus';
import { formatDateTime, formatRelative } from '../../core/i18n/date-time';
import { Auth } from '../../core/auth/auth';
import { ProjectContext } from '../../core/project/project-context';
import { COMMENT_MAX_LENGTH, Comment, CommentTarget } from '../../model/comment';
import { KanopEvent } from '../../model/event';
import { userName } from '../../model/user';
import { linkParts } from '../../core/text/links';
import { UserAvatar } from '../user-avatar/user-avatar';

const COMPOSER_ID = 'kn-comment-thread-input';
const SUBMIT_ID = 'kn-comment-thread-submit-button';
const TITLE_ID = 'kn-comment-thread-title';

/** Server order: oldest first. */
function byCreation(a: Comment, b: Comment): number {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id;
}

@Component({
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiButtonLoading,
    TuiDataList,
    TuiDropdown,
    TuiError,
    TuiHint,
    TuiLabel,
    TuiLink,
    TuiNotification,
    TuiSkeleton,
    TuiTextarea,
    TuiTextfield,
    UserAvatar,
  ],
  selector: 'kn-comment-thread',
  styleUrl: './comment-thread.scss',
  templateUrl: './comment-thread.html',
})
export class CommentThread {
  private readonly api = inject(CommentApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = inject(ProjectContext);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly auth = inject(Auth);
  private readonly injector = inject(Injector);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly projectId = input<number | null>(null);
  /** Set instead of `projectId` for a page of a documentation space. */
  readonly spaceId = input<number | null>(null);
  private readonly owner = computed<DocTarget | null>(() => {
    const spaceId = this.spaceId();
    return spaceId === null ? this.projectId() : spaceTarget(spaceId);
  });
  readonly target = input.required<CommentTarget>();
  readonly writable = input(false);
  /** Level of the "Comments" heading: one below the host's own heading. */
  readonly headingLevel = input<3 | 4>(3);
  readonly countChange = output<number>();

  protected readonly comments = signal<Comment[]>([]);
  protected readonly loading = signal(false);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly posting = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly savingEdit = signal(false);
  protected readonly menuId = signal<number | null>(null);
  protected readonly now = signal(Date.now());
  protected readonly placeholders = [1, 2];
  protected readonly maxLength = COMMENT_MAX_LENGTH;
  // Tall enough for the longest comment as displayed, so editing does not shrink it into a scroll box.
  protected readonly editMaxRows = 40;

  protected readonly composer = new FormControl('', { nonNullable: true });
  protected readonly editor = new FormControl('', { nonNullable: true });
  private readonly composerValue = toSignal(
    this.composer.valueChanges.pipe(startWith(this.composer.value)),
    { initialValue: '' },
  );
  private readonly editorValue = toSignal(
    this.editor.valueChanges.pipe(startWith(this.editor.value)),
    { initialValue: '' },
  );
  private editOriginal = '';
  private focusFrame: number | null = null;

  protected readonly canPost = computed(() => sendable(this.composerValue()));
  protected readonly canSaveEdit = computed(() => sendable(this.editorValue()));
  protected readonly composerError = computed(() => this.tooLong(this.composerValue()));
  protected readonly editorError = computed(() => this.tooLong(this.editorValue()));
  protected readonly bodyParts = computed(
    () => new Map(this.comments().map((comment) => [comment.id, linkParts(comment.body)])),
  );
  protected readonly readOnlyKey = computed(() =>
    this.context.project()?.archived ? 'common.archivedReadOnly' : 'comments.readOnly',
  );
  protected readonly domId = computed(
    () => `kn-comment-thread-${this.target().type.toLowerCase()}-${this.target().id}`,
  );

  constructor() {
    effect(() => {
      this.domId();
      this.owner();
      untracked(() => this.reset());
    });
    inject(DestroyRef).onDestroy(() => this.cancelFocusFrame());
    effect(() => {
      if (this.failed()) {
        this.composer.disable();
      } else {
        this.composer.enable();
      }
    });
    onProjectEvents(this.projectId, 'comment', (event) => this.receive(event));
    onSpaceEvents(this.spaceId, 'comment', (event) => this.receive(event));
  }

  /**
   * Comments of others on this item, with the rights the server computed for this reader. A
   * comment being edited that someone deletes ends the edit with a notice.
   */
  private receive(event: KanopEvent): void {
    if (event.type === RESET_EVENT) {
      if (this.loaded()) {
        this.load();
      }
      return;
    }
    const target = this.target();
    const next = applyChange(this.comments(), event, {
      belongs: (comment) => comment.targetType === target.type && comment.targetId === target.id,
      order: byCreation,
    });
    if (next === this.comments()) {
      return;
    }
    const editing = this.editingId();
    if (editing !== null && !next.some((comment) => comment.id === editing)) {
      this.editingId.set(null);
      this.notifications
        .open(this.transloco.translate('live.commentDeleted'), { appearance: 'warning' })
        .subscribe();
    }
    this.now.set(Date.now());
    this.setComments(next);
  }

  /** True when the composer or an inline edit holds text that would be lost. */
  dirty(): boolean {
    return this.editDirty() || this.composer.value.trim().length > 0;
  }

  editDirty(): boolean {
    return this.editingId() !== null && this.editor.value !== this.editOriginal;
  }

  /** Lets a host saving its own form first ask whether a pending comment edit may be dropped. */
  confirmDiscardEdit(): Observable<boolean> {
    return this.discardEdit().pipe(map(() => true));
  }

  protected authorName(comment: Comment): string {
    return userName(comment.author);
  }

  private tooLong(text: string): string | null {
    this.lang();
    const over = text.trim().length - COMMENT_MAX_LENGTH;
    return over > 0
      ? this.transloco.translate('comments.tooLong', { count: over, max: COMMENT_MAX_LENGTH })
      : null;
  }

  protected relative(iso: string): string {
    return formatRelative(iso, this.lang(), this.now());
  }

  protected absolute(iso: string): string {
    return formatDateTime(iso, this.lang());
  }

  protected hasMenu(comment: Comment): boolean {
    return this.writable() && (comment.canEdit || comment.canDelete);
  }

  // The Retry button disappears while loading, which would drop focus to the body, out of reach
  // of the host's Escape handling.
  protected retry(): void {
    this.host.querySelector<HTMLElement>(`[data-testid="${TITLE_ID}"]`)?.focus();
    this.load();
  }

  protected load(): void {
    const owner = this.owner();
    if (owner === null) {
      return;
    }
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(owner, this.target()).subscribe({
      next: (comments) => {
        this.now.set(Date.now());
        this.loading.set(false);
        this.loaded.set(true);
        this.setComments(comments);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected submitShortcut(event: Event): void {
    event.preventDefault();
    this.post();
  }

  protected post(): void {
    const body = this.composer.value.trim();
    const owner = this.owner();
    if (owner === null || !this.writable() || !sendable(body) || this.posting()) {
      return;
    }
    const active = this.host.ownerDocument.activeElement;
    const fromButton = active instanceof HTMLElement && active.dataset['testid'] === SUBMIT_ID;
    this.posting.set(true);
    this.api.create(owner, this.target(), { body }).subscribe({
      next: (comment) => {
        this.posting.set(false);
        this.composer.reset('');
        this.now.set(Date.now());
        this.setComments([...this.comments(), comment]);
        this.success('comments.saved');
        this.revealComposer();
        // The Comment button disables itself once the composer is empty, which drops its focus to the body.
        if (fromButton) {
          this.focusAfterRender([COMPOSER_ID]);
        }
      },
      error: (error: unknown) => {
        this.posting.set(false);
        this.fail(error);
      },
    });
  }

  protected openMenu(comment: Comment, open: boolean): void {
    this.menuId.set(open ? comment.id : null);
  }

  protected startEdit(comment: Comment): void {
    this.menuId.set(null);
    this.confirmDiscardEdit().subscribe(() => {
      this.editOriginal = comment.body;
      this.editor.reset(comment.body);
      this.editingId.set(comment.id);
      restoreFocus(this.injector, this.host, [`kn-comment-${comment.id}-edit-input`]);
    });
  }

  protected cancelEdit(): void {
    const id = this.editingId();
    this.editingId.set(null);
    if (id !== null) {
      this.focusAfterRender([`kn-comment-${id}-menu`, TITLE_ID]);
    }
  }

  protected cancelOnEscape(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const id = this.editingId();
    if (id === null) {
      return;
    }
    if (!this.editDirty()) {
      this.cancelEdit();
      return;
    }
    this.discardEdit().subscribe((confirm) =>
      this.focusAfterDialog([`kn-comment-${id}-menu`, TITLE_ID], confirm),
    );
  }

  protected saveShortcut(event: Event): void {
    event.preventDefault();
    this.saveEdit();
  }

  protected saveEdit(): void {
    const id = this.editingId();
    const body = this.editor.value.trim();
    const owner = this.owner();
    if (owner === null || id === null || !sendable(body) || this.savingEdit()) {
      return;
    }
    this.savingEdit.set(true);
    this.api.update(owner, id, { body }).subscribe({
      next: (saved) => {
        this.savingEdit.set(false);
        this.editingId.set(null);
        this.setComments(this.comments().map((c) => (c.id === saved.id ? saved : c)));
        this.success('comments.updated');
        this.focusAfterRender([`kn-comment-${id}-menu`, TITLE_ID]);
      },
      error: (error: unknown) => {
        this.savingEdit.set(false);
        this.failAndReloadIfGone(error);
      },
    });
  }

  protected remove(comment: Comment): void {
    this.menuId.set(null);
    const owner = this.owner();
    if (owner === null) {
      return;
    }
    const own = comment.author.id === this.auth.me()?.id;
    this.confirmed(() =>
      confirmAction(
        this.dialogs,
        this.transloco,
        own ? 'comments.confirmDelete.titleOwn' : 'comments.confirmDelete.title',
        'comments.confirmDelete.body',
        { author: this.authorName(comment) },
        'comments.confirmDelete.yes',
        'primary-destructive',
      ),
    ).subscribe((confirm) =>
      this.api.delete(owner, comment.id).subscribe({
        next: () => {
          if (this.editingId() === comment.id) {
            this.editingId.set(null);
          }
          this.setComments(this.comments().filter((c) => c.id !== comment.id));
          this.success('comments.deleted');
          this.focusAfterDialog([COMPOSER_ID, TITLE_ID], confirm);
        },
        error: (error: unknown) => this.failAndReloadIfGone(error),
      }),
    );
  }

  private reset(): void {
    this.comments.set([]);
    this.loaded.set(false);
    this.editingId.set(null);
    this.composer.reset('');
    this.load();
  }

  private setComments(comments: Comment[]): void {
    this.comments.set(comments);
    this.countChange.emit(comments.length);
  }

  private revealComposer(): void {
    afterNextRender(
      () =>
        this.host
          .querySelector('.composer-actions')
          ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }),
      { injector: this.injector },
    );
  }

  // The menu or the edited textarea disappears with the change, which drops focus to the body.
  private focusAfterRender(testIds: string[]): void {
    const active = this.host.ownerDocument.activeElement;
    if (active instanceof HTMLElement && this.host.contains(active)) {
      active.blur();
    }
    restoreFocus(this.injector, this.host, testIds);
  }

  private discardEdit(): Observable<Element | null> {
    if (!this.editDirty()) {
      return of(null);
    }
    return this.confirmed(() =>
      confirmAction(
        this.dialogs,
        this.transloco,
        'common.discardTitle',
        'common.discardConfirm',
        undefined,
        'common.discard',
        'primary-destructive',
        'common.keepEditing',
      ),
    ).pipe(tap(() => this.editingId.set(null)));
  }

  /** Emits, on confirmation, the confirm dialog element opened by `open` (still leaving the DOM). */
  private confirmed(open: () => Observable<boolean>): Observable<Element | null> {
    const doc = this.host.ownerDocument;
    const before = new Set(Array.from(doc.querySelectorAll('tui-dialog')));
    return open().pipe(
      map(() => Array.from(doc.querySelectorAll('tui-dialog')).find((d) => !before.has(d)) ?? null),
    );
  }

  // The confirm's focus trap stays active during its leave animation and pulls outside focus back
  // into itself, then leaves focus on the body once removed. Wait for that confirm to leave, then
  // focus the target, unless the user has moved focus elsewhere meanwhile.
  private focusAfterDialog(testIds: string[], confirm: Element | null): void {
    const doc = this.host.ownerDocument;
    const deadline = Date.now() + 2000;
    const step = (): void => {
      this.focusFrame = null;
      const active = doc.activeElement;
      // Focus returned inside the thread (e.g. to a menu button about to disappear) is not a user
      // move; a text field there or anything outside the thread and the confirm is.
      const idle =
        !active ||
        active === doc.body ||
        !!confirm?.contains(active) ||
        (this.host.contains(active) && !active.matches('input, textarea'));
      if (!idle) {
        return;
      }
      const target = testIds
        .map((id) => this.host.querySelector<HTMLElement>(`[data-testid="${id}"]`))
        .find((element) => element !== null);
      // The app root stays inert until the modal's leave animation ends, after the confirm left.
      const blocked = confirm?.isConnected || !!target?.closest('[inert]');
      if (blocked && Date.now() < deadline) {
        this.focusFrame = requestAnimationFrame(step);
        return;
      }
      target?.focus();
    };
    afterNextRender(
      () => {
        this.cancelFocusFrame();
        this.focusFrame = requestAnimationFrame(step);
      },
      { injector: this.injector },
    );
  }

  private cancelFocusFrame(): void {
    if (this.focusFrame !== null) {
      cancelAnimationFrame(this.focusFrame);
      this.focusFrame = null;
    }
  }

  private failAndReloadIfGone(error: unknown): void {
    const { code } = apiError(error);
    this.fail(error);
    if (code === 'COMMENT_NOT_FOUND') {
      this.editingId.set(null);
      this.load();
    }
  }

  private success(key: string): void {
    this.notifications.open(this.transloco.translate(key), { appearance: 'positive' }).subscribe();
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}

function sendable(text: string): boolean {
  const length = text.trim().length;
  return length > 0 && length <= COMMENT_MAX_LENGTH;
}
