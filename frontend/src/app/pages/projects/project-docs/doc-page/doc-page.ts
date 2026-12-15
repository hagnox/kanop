// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiHeader } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import {
  EMPTY,
  Observable,
  catchError,
  concatMap,
  debounceTime,
  defaultIfEmpty,
  filter,
  finalize,
  from,
  map,
  of,
  switchMap,
  takeWhile,
  tap,
  toArray,
} from 'rxjs';
import { apiError, errorMessage, isGone } from '../../../../core/api-error';
import { confirmDiscard, discardGuardOptions } from '../../../../core/discard-guard';
import { DocApi } from '../../../../core/docs/doc-api';
import { RemoteChange } from '../../../../core/events/live-item';
import { formatDateTime, formatRelative } from '../../../../core/i18n/date-time';
import { DocContainer } from '../../../../core/docs/doc-container';
import { DocTarget } from '../../../../core/docs/doc-target';
import { HasUnsavedChanges } from '../../../../core/routing/unsaved-changes-guard';
import {
  DocAttachment,
  DocPage,
  DocPageCodeLink,
  DocReference,
  DocSection,
} from '../../../../model/doc';
import { KanopEvent } from '../../../../model/event';
import { userName } from '../../../../model/user';
import { ClampHint } from '../../../../shared/clamp-hint/clamp-hint';
import { HEADING_ID_PREFIX, MermaidFence } from '../../../../shared/markdown-view/markdown-render';
import {
  MarkdownHeading,
  MarkdownSectionSpot,
  MarkdownView,
} from '../../../../shared/markdown-view/markdown-view';
import { NotFoundState } from '../../../../shared/not-found-state/not-found-state';
import { RemoteChangeNotice } from '../../../../shared/remote-change-notice/remote-change-notice';
import { DocOutlineStore } from '../doc-outline-store';
import { nodeOf } from '../doc-tree-model';
import { DocTreeStore } from '../doc-tree-store';
import {
  DocConflictChoice,
  DocConflictData,
  DocConflictDialog,
} from './doc-conflict-dialog/doc-conflict-dialog';
import { DrawioEditor } from './doc-diagram-button/drawio-editor';
import { fenceFragment } from './doc-fence-edit';
import { DocMermaidDialog, DocMermaidDialogData } from './doc-mermaid-dialog/doc-mermaid-dialog';
import {
  DocPageAttachments,
  attachmentUrls,
  drawingIds,
} from './doc-page-attachments/doc-page-attachments';
import { withAttachment } from '../../../../core/files/attachment-list';
import { DocPageCodeLinkPanel } from './doc-page-code-link/doc-page-code-link';
import { DocPageComments } from './doc-page-comments/doc-page-comments';
import {
  DocDraftsChoice,
  DocDraftsData,
  DocDraftsDialog,
} from './doc-drafts-dialog/doc-drafts-dialog';
import { DocPageEditor } from './doc-page-editor/doc-page-editor';
import { mergeReferences, referenceCandidates } from './doc-references';
import { DocSectionAddEditor } from './doc-section-add-editor/doc-section-add-editor';
import {
  SectionAddDraft,
  SectionDraft,
  SectionEditDraft,
  addKey,
  editKey,
  sameParts,
  sectionMarkdown,
} from './doc-section-drafts';
import { SectionTarget, findSection, sectionEdit, sectionFragment } from './doc-section-edit';
import { DocSectionInlineEditor } from './doc-section-inline-editor/doc-section-inline-editor';

/** The query parameter that keeps a page in write mode across a reload: `?mode=edit`. */
export const WRITE_MODE = 'edit';
/** The server's limit on a page body, in bytes of UTF-8 (`VALIDATION_ERROR` above). */
export const DOC_BODY_MAX_BYTES = 512 * 1024;
const RESOLVE_DELAY_MS = 600;
const CONFLICT = new PolymorpheusComponent(DocConflictDialog);
const MERMAID = new PolymorpheusComponent(DocMermaidDialog);
const DRAFTS = new PolymorpheusComponent(DocDraftsDialog);
const HEADING_LINE = /^#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

interface Draft {
  title: string;
  body: string;
}

type Load = 'loading' | 'failed' | 'missing' | 'ready';

/** Root variable added to the page's scroll padding while the whole-page editor is open. */
const STUCK_EDITOR_VAR = '--kn-doc-stuck-editor';

/**
 * A documentation page: its Markdown rendered for every reader, and for writers an editor with a
 * live preview. Writers switch the page to write mode, where each section and diagram has its edit
 * button; read mode shows none. In write mode sections open in their editors at their place in the
 * page, several at once, each saved on its own. A save sends the version the edits started from;
 * when someone saved in between, the user picks between their text and the saved one. Other
 * people's saves follow live: a page being read is read again, a page being edited only shows who
 * changed it.
 */
@Component({
  imports: [
    ClampHint,
    DocPageAttachments,
    DocPageCodeLinkPanel,
    DocPageComments,
    DocPageEditor,
    DocSectionAddEditor,
    DocSectionInlineEditor,
    MarkdownView,
    NotFoundState,
    RemoteChangeNotice,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiHeader,
    TuiHint,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-doc-page',
  styleUrl: './doc-page.scss',
  templateUrl: './doc-page.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class DocPageView implements HasUnsavedChanges {
  private readonly document = inject(DOCUMENT);
  private readonly api = inject(DocApi);
  private readonly container = inject(DocContainer);
  private readonly store = inject(DocTreeStore);
  private readonly outline = inject(DocOutlineStore);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly pageId = toSignal(
    this.route.paramMap.pipe(map((params) => Number(params.get('pageId')))),
    { initialValue: null },
  );
  private readonly modeParam = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('mode'))),
    { initialValue: null },
  );
  protected readonly target = this.store.target;
  protected readonly canWrite = this.container.canWrite;
  private readonly drawio = inject(DrawioEditor);
  /** draw.io diagrams can be edited from the page while draw.io can be opened at all. */
  protected readonly canDraw = computed(() => this.canWrite() && this.drawio.origin() !== null);
  protected readonly canComment = this.container.canComment;
  protected readonly codeLinksActive = this.container.codeLinks;
  /** Set by the code link panel; the header shows its to-review state. */
  protected readonly codeLink = signal<DocPageCodeLink | null>(null);
  /** Kept in the URL; a reader who opens it gets read mode. */
  protected readonly writeMode = computed(() => this.canWrite() && this.modeParam() === WRITE_MODE);

  private readonly editorView = viewChild(DocPageEditor);
  private readonly commentsPanel = viewChild(DocPageComments);
  private readonly bodyView = viewChild(MarkdownView);
  private readonly header = viewChild<ElementRef<HTMLElement>>('header');
  /** Height of the page header stuck over the whole-page editor. */
  protected readonly stuckHeader = signal(0);
  protected readonly state = signal<Load>('loading');
  protected readonly page = signal<DocPage | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  /** The whole-page editor is open. */
  protected readonly editing = computed(() => this.draft() !== null);
  /** Sections and new sections open in their editors on the page, in the order opened. */
  protected readonly drafts = signal<readonly SectionDraft[]>([]);
  protected readonly openParts = computed(() => this.drafts().map((draft) => draft.part), {
    equal: sameParts,
  });
  private readonly draftsDirty = computed(() => this.drafts().some((draft) => draft.dirty()));
  /** Sections being read from the server for an editor: a second press waits for it. */
  private readonly opening = new Set<string>();
  /** The heading of a section saved under a new heading, until its edit button is focused. */
  private renamedHeading: string | null = null;
  /** The save, discard or stay question is open, or Save all is running. */
  private resolvingDrafts = false;
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly remote = signal<RemoteChange | null>(null);
  /** References met while editing: resolved by the server or chosen in the picker. */
  private readonly found = signal<readonly DocReference[]>([]);
  /** Kept by the attachments panel; the body and the preview show their images. */
  protected readonly attachments = signal<readonly DocAttachment[]>([]);
  protected readonly attachmentUrl = computed(() => attachmentUrls(this.attachments()));
  protected readonly drawings = computed(() => drawingIds(this.attachments()));
  /** The resolve endpoint answered 404 (server without it): not asked again on this page. */
  private resolveMissing = false;
  /** The headings on screen, to find the one a new section brings once the page renders it. */
  private headingIds = new Set<string>();
  /** The heading of the section just added, until it is on screen and its edit button focused. */
  private addedHeading: string | null = null;

  protected readonly editor = computed(() => {
    const user = this.page()?.updatedBy;
    return user ? userName(user) : '';
  });
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  /** Relative, with the exact date in a hint, as the pages citing an item show it. */
  protected readonly updated = computed(() => {
    const at = this.page()?.updatedAt;
    if (!at) {
      return null;
    }
    const lang = this.lang();
    return { at, when: formatRelative(at, lang, Date.now()), exact: formatDateTime(at, lang) };
  });
  protected readonly references = computed(() =>
    mergeReferences(this.page()?.references ?? [], this.found()),
  );
  protected readonly dirty = computed(() => {
    const draft = this.draft();
    const page = this.page();
    if (draft === null || page === null) {
      return false;
    }
    return draft.title !== page.title || draft.body !== page.body;
  });
  protected readonly titleError = computed(() =>
    this.submitted() && (this.draft()?.title.trim() ?? '') === ''
      ? this.transloco.translate('validation.required')
      : null,
  );
  protected readonly bodyError = computed(() => {
    const body = this.draft()?.body ?? '';
    return new TextEncoder().encode(body).length > DOC_BODY_MAX_BYTES
      ? this.transloco.translate('docs.editor.tooLong', { max: DOC_BODY_MAX_BYTES / 1024 })
      : null;
  });
  protected readonly backLink = computed(() => this.container.home()?.join('/') ?? '/');
  protected readonly placeholders = [1, 2, 3];

  constructor() {
    this.drawio.ensureLoaded();
    effect((onCleanup) => {
      const header = this.header()?.nativeElement;
      const tools = this.editorView()?.top()?.nativeElement;
      if (!header || !tools || !this.editing() || typeof ResizeObserver === 'undefined') {
        this.stuckHeader.set(0);
        return;
      }
      const root = this.document.documentElement;
      const observer = new ResizeObserver(() => {
        const stuck = header.getBoundingClientRect().height + tools.getBoundingClientRect().height;
        this.stuckHeader.set(header.getBoundingClientRect().height);
        // A field or the caret scrolled into view lands below the header and tools, not under.
        root.style.setProperty(STUCK_EDITOR_VAR, `${stuck}px`);
      });
      observer.observe(header);
      observer.observe(tools);
      onCleanup(() => {
        observer.disconnect();
        root.style.removeProperty(STUCK_EDITOR_VAR);
      });
    });
    effect(() => {
      const target = this.target();
      const pageId = this.pageId();
      untracked(() => {
        this.leaveEditor();
        this.drafts.set([]);
        this.page.set(null);
        this.found.set([]);
        this.resolveMissing = false;
        if (target !== null && pageId !== null) {
          this.load(target, pageId);
        }
      });
    });
    // A page read here follows the tree: someone else's save, or a rename from the tree. Sections
    // open in their editors stay open across it; a page in the whole-page editor is read again
    // once the editor closes.
    effect(() => {
      const id = this.pageId();
      const node = id === null ? null : this.store.find(id);
      const page = this.page();
      if (
        node &&
        page &&
        node.id === page.id &&
        node.updatedAt !== page.updatedAt &&
        !this.editing()
      ) {
        untracked(() => this.load(this.target()!, page.id, false));
      }
    });
    // The rendered body fills the outline (`showSections`); anything else on screen empties it.
    effect(() => {
      const page = this.page();
      const editing = this.editing();
      untracked(() => this.outline.editing.set(editing));
      if (this.state() !== 'ready' || !page || editing || !page.body.trim()) {
        untracked(() => this.outline.clear(page?.id ?? null));
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.outline.clear(this.page()?.id ?? null);
      this.outline.editing.set(false);
    });
    // Write mode can also go by another way than Done (browser Back, a link without the mode):
    // changed sections are not dropped unseen, the writer is asked as with Done.
    effect(() => {
      if (this.writeMode() || this.drafts().length === 0) {
        return;
      }
      untracked(() => {
        if (!this.draftsDirty()) {
          this.drafts.set([]);
          return;
        }
        // While the question is already asked, its answer decides: a second one would hold a list
        // the first may have discarded.
        const asking = this.resolvingDrafts;
        void this.router
          .navigate([], {
            relativeTo: this.route,
            queryParams: { mode: WRITE_MODE },
            queryParamsHandling: 'merge',
            preserveFragment: true,
            replaceUrl: true,
          })
          .then(() => {
            if (!asking) {
              this.leaveWriteMode(true);
            }
          });
      });
    });
    this.container.onEvents('docPage', (event, target) => this.onEvent(event, target));
    toObservable(computed(() => this.draft()?.body ?? null))
      .pipe(
        debounceTime(RESOLVE_DELAY_MS),
        map((body) => {
          const known = new Set(this.references().map((reference) => reference.reference));
          return body === null || this.resolveMissing ? [] : referenceCandidates(body, known);
        }),
        filter((candidates) => candidates.length > 0),
        switchMap((candidates) =>
          this.api.resolveReferences(this.target()!, candidates).pipe(
            catchError((error: unknown) => {
              this.resolveMissing ||= error instanceof HttpErrorResponse && error.status === 404;
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((resolved) => this.found.update((found) => mergeReferences(found, resolved)));
  }

  protected showSections(headings: readonly MarkdownHeading[]): void {
    const page = this.page();
    if (page) {
      this.outline.show(page.id, headings);
    }
    const added = this.addedHeading;
    // The first render after the add shows it, found or not (inline Markdown changes the text).
    this.addedHeading = null;
    const fresh = added
      ? headings.find((heading) => heading.text === added && !this.headingIds.has(heading.id))
      : undefined;
    const renamed = this.renamedHeading;
    this.renamedHeading = null;
    const target =
      fresh ?? (renamed ? headings.find((heading) => heading.text === renamed) : undefined);
    if (target) {
      this.bodyView()?.focusEditButton(
        `kn-markdown-section-edit-${target.id.slice(HEADING_ID_PREFIX.length)}`,
      );
    }
    this.headingIds = new Set(headings.map((heading) => heading.id));
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() || this.draftsDirty() || this.commentDirty();
  }

  /** Leaving the page with sections open asks what to do with them, then about the rest. */
  confirmLeave(): Observable<boolean> {
    return this.resolveDrafts().pipe(
      switchMap((resolved) => {
        if (!resolved) {
          return of(false);
        }
        return this.dirty() || this.commentDirty()
          ? confirmDiscard(this.dialogs, this.transloco).pipe(defaultIfEmpty(false))
          : of(true);
      }),
    );
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  protected retry(): void {
    const target = this.target();
    const pageId = this.pageId();
    if (target !== null && pageId !== null) {
      this.load(target, pageId);
    }
  }

  protected enterWriteMode(): void {
    this.setMode(WRITE_MODE, 'kn-doc-page-done-button');
  }

  /** Open sections are saved or dropped first, as the writer chooses. */
  protected leaveWriteMode(replaceUrl = false): void {
    this.resolveDrafts().subscribe((resolved) => {
      if (resolved) {
        this.setMode(null, 'kn-doc-page-edit-button', replaceUrl);
      }
    });
  }

  /**
   * The section anchor in the URL stays: the reader keeps their place. The button pressed is
   * replaced by the other mode's: the focus goes to its counterpart.
   */
  private setMode(mode: string | null, focus: string, replaceUrl = false): void {
    void this.router
      .navigate([], {
        relativeTo: this.route,
        queryParams: { mode },
        queryParamsHandling: 'merge',
        preserveFragment: true,
        replaceUrl,
      })
      .then(() => this.focusAfterRender(focus));
  }

  private focusAfterRender(testId: string): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  // The whole-page editor replaces the page: open sections are saved or dropped first, and the
  // comments panel goes, with its draft.
  protected edit(): void {
    this.resolveDrafts().subscribe((resolved) => {
      if (resolved) {
        this.editWholePage();
      }
    });
  }

  private editWholePage(): void {
    if (this.commentDirty()) {
      confirmDiscard(this.dialogs, this.transloco).subscribe(() => this.startEditing());
      return;
    }
    this.startEditing();
  }

  protected editDraft(key: string): SectionEditDraft | undefined {
    const draft = this.drafts().find((candidate) => candidate.part.key === key);
    return draft?.kind === 'edit' ? draft : undefined;
  }

  protected addDraft(key: string): SectionAddDraft | undefined {
    const draft = this.drafts().find((candidate) => candidate.part.key === key);
    return draft?.kind === 'add' ? draft : undefined;
  }

  /** Opens the section under a heading in its editor, at its place, read as it is now. */
  protected editSection(anchor: string): void {
    this.openSection({ anchor, intro: false });
  }

  /** Opens the text before the first heading in its editor. */
  protected editIntro(): void {
    this.openSection({ anchor: '', intro: true });
  }

  private openSection(target: SectionTarget): void {
    const page = this.page();
    const key = editKey(target);
    if (!page || this.focusDraft(key) || this.opening.has(key)) {
      return;
    }
    this.opening.add(key);
    this.readSection(page.id, target)
      .pipe(finalize(() => this.opening.delete(key)))
      .subscribe((read) => {
        if (read && this.canOpenOn(page)) {
          this.openDraft(
            new SectionEditDraft(target, sectionEdit(read.found, page.version, read.sections)),
          );
        }
      });
  }

  /**
   * Opens a new section's editor after the section it follows, or at the end. That section is read
   * now: if someone changes it before the save, the server refuses the insert and the conflict
   * dialog tells.
   */
  protected addSection(spot: MarkdownSectionSpot): void {
    const page = this.page();
    const target = spot.after;
    const key = addKey(target);
    if (!page || this.focusDraft(key) || this.opening.has(key)) {
      return;
    }
    if (!target) {
      this.openDraft(new SectionAddDraft(null, null, page.version, spot.level));
      return;
    }
    this.opening.add(key);
    this.readSection(page.id, target)
      .pipe(finalize(() => this.opening.delete(key)))
      .subscribe((read) => {
        if (read && this.canOpenOn(page)) {
          this.openDraft(new SectionAddDraft(target, read.found, page.version, spot.level));
        }
      });
  }

  /** After a section read: another page may be shown by now, or the section editors gone. */
  private canOpenOn(page: DocPage): boolean {
    return this.page()?.id === page.id && this.writeMode() && !this.editing();
  }

  private openDraft(draft: SectionDraft): void {
    this.drafts.update((drafts) => [...drafts, draft]);
  }

  /** Brings an editor already open into view, with the focus in its first field. */
  private focusDraft(key: string): boolean {
    if (!this.drafts().some((draft) => draft.part.key === key)) {
      return false;
    }
    const editor = [...this.host.nativeElement.querySelectorAll('[data-part]')].find(
      (element) => element.getAttribute('data-part') === key,
    );
    const field = editor?.querySelector<HTMLElement>('textarea, input');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'nearest' });
    return true;
  }

  /** The section a pencil names in the page as saved now; a notice when it is gone. */
  private readSection(
    pageId: number,
    target: SectionTarget,
  ): Observable<{ found: DocSection; sections: readonly DocSection[] } | null> {
    return this.api.listSections(this.target()!, pageId).pipe(
      map((sections) => {
        const found = findSection(sections, target);
        if (!found) {
          this.notify('docs.page.sectionGone', 'warning');
          return null;
        }
        return { found, sections };
      }),
      catchError((error: unknown) => {
        this.fail('docs.page.sectionLoadFailed', error);
        return of(null);
      }),
    );
  }

  protected saveDraft(draft: SectionDraft): void {
    this.saveOne(draft).subscribe();
  }

  /** Emits true once saved, false when it stays open (an error, a conflict not overwritten). */
  private saveOne(draft: SectionDraft): Observable<boolean> {
    if (draft.saving()) {
      return of(false);
    }
    return draft.kind === 'edit' ? this.saveSection(draft) : this.insertSection(draft);
  }

  /**
   * Saves one section as a fragment of the body. Its base version may be older than the page by
   * now (another section saved, a colleague's change): the server takes it while the section's
   * text is still found once in the page.
   */
  private saveSection(draft: SectionEditDraft): Observable<boolean> {
    const page = this.page();
    const target = this.target();
    if (!page || target === null) {
      return of(false);
    }
    if (!draft.dirty()) {
      this.closeDraft(draft);
      return of(true);
    }
    const edit = draft.edit();
    draft.saving.set(true);
    return this.api
      .replaceFragment(target, page.id, {
        baseVersion: edit.baseVersion,
        ...sectionFragment(edit, draft.body()),
      })
      .pipe(
        map((saved) => {
          this.showSaved(saved);
          const heading = HEADING_LINE.exec(draft.body().split('\n', 1)[0])?.[1];
          if (!draft.target.intro && heading !== undefined && heading !== edit.heading) {
            this.renamedHeading = heading;
            this.closeDraft(draft, false);
          } else {
            this.closeDraft(draft);
          }
          this.notify(
            draft.target.intro ? 'docs.page.introSaved' : 'docs.page.sectionSaved',
            'positive',
            { section: edit.heading, title: saved.title },
          );
          return true;
        }),
        catchError((error: unknown) => {
          if (apiError(error).code === 'DOC_PAGE_CONFLICT') {
            return this.sectionConflict(draft, error);
          }
          this.fail('docs.page.saveFailed', error);
          return of(false);
        }),
        finalize(() => draft.saving.set(false)),
      );
  }

  /** Someone changed this section since it was read: the other open sections are not touched. */
  private sectionConflict(draft: SectionEditDraft, error: unknown): Observable<boolean> {
    const currentVersion = conflictVersion(error);
    const pageId = this.page()!.id;
    return this.dialogs
      .open<DocConflictChoice>(CONFLICT, {
        label: this.transloco.translate('docs.page.conflictTitle'),
        size: 'm',
        data: { actor: null, currentVersion, section: true } satisfies DocConflictData,
      })
      .pipe(
        defaultIfEmpty(null),
        switchMap((choice) => {
          if (!choice) {
            return of(false);
          }
          // Now, while the browser still counts the click: after the read it may refuse the copy.
          if (choice === 'copy') {
            this.copyText(draft.body(), 'docs.page.copied');
          }
          return this.readSection(pageId, draft.target).pipe(
            switchMap((read) => {
              if (!read) {
                return of(false);
              }
              const fresh = sectionEdit(read.found, currentVersion, read.sections);
              if (choice === 'overwrite') {
                // The text typed replaces the section as it is now.
                draft.edit.set(fresh);
                return this.saveSection(draft);
              }
              draft.reset(fresh);
              this.read(pageId, () => undefined);
              return of(false);
            }),
          );
        }),
      );
  }

  /** Adds a new section after the one it follows as read when its editor opened. */
  private insertSection(draft: SectionAddDraft): Observable<boolean> {
    const page = this.page();
    const target = this.target();
    if (!page || target === null) {
      return of(false);
    }
    if (!draft.heading().trim()) {
      draft.submitted.set(true);
      this.focusDraft(draft.part.key);
      return of(false);
    }
    const section = draft.input();
    draft.saving.set(true);
    draft.failed.set(false);
    return this.api
      .addSection(target, page.id, {
        baseVersion: draft.baseVersion,
        after: draft.after?.text ?? '',
        ...section,
      })
      .pipe(
        map((saved) => {
          this.showSaved(saved);
          this.addedHeading = section.heading;
          this.closeDraft(draft, false);
          this.notify('docs.page.sectionAdded', 'positive', {
            section: section.heading,
            title: saved.title,
          });
          return true;
        }),
        catchError((error: unknown) => {
          if (apiError(error).code === 'DOC_PAGE_CONFLICT') {
            return this.insertConflict(draft, error);
          }
          draft.failed.set(true);
          return of(false);
        }),
        finalize(() => draft.saving.set(false)),
      );
  }

  /** "Add anyway" adds the section after the one it follows as that section is now. */
  private insertConflict(draft: SectionAddDraft, error: unknown): Observable<boolean> {
    const currentVersion = conflictVersion(error);
    const pageId = this.page()!.id;
    return this.dialogs
      .open<DocConflictChoice>(CONFLICT, {
        label: this.transloco.translate('docs.page.conflictTitle'),
        size: 'm',
        data: { actor: null, currentVersion, insert: true } satisfies DocConflictData,
      })
      .pipe(
        defaultIfEmpty(null),
        switchMap((choice) => {
          if (!choice) {
            return of(false);
          }
          if (choice !== 'overwrite') {
            if (choice === 'copy') {
              this.copyText(sectionMarkdown(draft.input()), 'docs.page.sectionCopied');
            }
            this.closeDraft(draft, false);
            this.read(pageId, () => undefined);
            return of(false);
          }
          const target = draft.target;
          const after = target ? this.readSection(pageId, target) : of(null);
          return after.pipe(
            switchMap((read) => {
              if (target && !read) {
                return of(false);
              }
              draft.after = read?.found ?? null;
              draft.baseVersion = currentVersion;
              return this.insertSection(draft);
            }),
          );
        }),
      );
  }

  /** Asks before dropping a section's changes. */
  protected cancelDraft(draft: SectionDraft): void {
    // Escape still reaches here while the save runs: its result would land anyway.
    if (draft.saving()) {
      return;
    }
    if (!draft.dirty()) {
      this.closeDraft(draft);
      return;
    }
    confirmDiscard(this.dialogs, this.transloco, {
      key: 'docs.inline.discardConfirm',
      params: { section: this.draftName(draft) },
    }).subscribe(() => this.closeDraft(draft));
  }

  /** Closes an editor; the focus goes back to the button that opened it, once on screen again. */
  private closeDraft(draft: SectionDraft, focus = true): void {
    this.drafts.update((drafts) => drafts.filter((candidate) => candidate !== draft));
    if (!focus) {
      return;
    }
    const target = draft.target;
    if (!target) {
      this.focusAfterRender('kn-markdown-section-add-end');
      return;
    }
    const key =
      draft.kind === 'edit'
        ? target.intro
          ? 'kn-markdown-intro-edit'
          : `kn-markdown-section-edit-${target.anchor}`
        : target.intro
          ? 'kn-markdown-intro-add'
          : `kn-markdown-section-add-${target.anchor}`;
    afterNextRender(() => this.bodyView()?.focusEditButton(key), { injector: this.injector });
  }

  /**
   * Done, Edit all, leaving the page: with sections changed and open, the writer saves them all,
   * drops them all or stays. Emits true when none is left open.
   */
  private resolveDrafts(): Observable<boolean> {
    const dirty = this.drafts().filter((draft) => draft.dirty());
    if (dirty.length === 0) {
      this.drafts.set([]);
      return of(true);
    }
    this.resolvingDrafts = true;
    return this.dialogs
      .open<DocDraftsChoice>(DRAFTS, {
        label: this.transloco.translate('docs.inline.draftsTitle'),
        size: 'm',
        data: { sections: dirty.map((draft) => this.draftName(draft)) } satisfies DocDraftsData,
      })
      .pipe(
        defaultIfEmpty(null),
        switchMap((choice) => {
          if (choice === 'discard') {
            this.drafts.set([]);
            return of(true);
          }
          return choice === 'save' ? this.saveAll(dirty) : of(false);
        }),
        finalize(() => (this.resolvingDrafts = false)),
      );
  }

  /** One after the other, stopping at the first that stays open (it says why). */
  private saveAll(dirty: readonly SectionDraft[]): Observable<boolean> {
    return from(dirty).pipe(
      concatMap((draft) => this.saveOne(draft)),
      takeWhile(Boolean, true),
      toArray(),
      map((saved) => saved.length === dirty.length && saved.every(Boolean)),
      tap((all) => {
        if (all) {
          this.drafts.set([]);
        }
      }),
    );
  }

  private draftName(draft: SectionDraft): string {
    if (draft.kind === 'add') {
      const heading = draft.heading().trim();
      return heading
        ? this.transloco.translate('docs.inline.newSectionNamed', { heading })
        : this.transloco.translate('docs.inline.newSection');
    }
    return draft.target.intro
      ? this.transloco.translate('docs.inline.intro')
      : draft.edit().heading;
  }

  protected addLabel(draft: SectionAddDraft): string {
    const after = draft.after;
    if (!after) {
      return this.transloco.translate('docs.addSection.titleAtEnd');
    }
    return after.level === 0
      ? this.transloco.translate('docs.addSection.titleAfterIntro')
      : this.transloco.translate('docs.addSection.titleAfter', { section: after.heading });
  }

  private showSaved(saved: DocPage): void {
    this.page.set(saved);
    this.store.upsert(nodeOf(saved));
  }

  /** Opens the source of one mermaid diagram; saving it replaces only its fence in the body. */
  protected editDiagram(fence: MermaidFence): void {
    const page = this.page();
    const target = this.target();
    if (!page || target === null) {
      return;
    }
    const data: DocMermaidDialogData = {
      source: fence.content.replace(/\n$/, ''),
      save: (source) =>
        this.api
          .replaceFragment(target, page.id, {
            baseVersion: page.version,
            ...fenceFragment(page.body, fence, source),
          })
          .pipe(tap((saved) => this.showSaved(saved))),
    };
    this.dialogs
      .open<boolean>(MERMAID, {
        label: this.transloco.translate('docs.mermaid.title'),
        size: 'l',
        appearance: 'taiga kn-mermaid',
        data,
        ...discardGuardOptions(this.dialogs, this.transloco),
      })
      .subscribe((saved) => {
        if (saved) {
          this.notify('docs.mermaid.saved', 'positive');
          // The button the dialog would give the focus back to was replaced when the page saved.
          this.bodyView()?.focusEditButton(`kn-markdown-diagram-edit-${fence.index}`);
        }
      });
  }

  /** Opens a draw.io diagram of the page in draw.io; the body does not change. */
  protected editDrawing(id: number): void {
    const page = this.page();
    const target = this.target();
    const attachment = this.attachments().find((candidate) => candidate.id === id);
    if (!page || target === null || !attachment) {
      return;
    }
    this.drawio
      .open({ target, pageId: page.id, attachment, name: attachment.name })
      .subscribe((saved) => this.attachments.update((list) => withAttachment(list, saved)));
  }

  private commentDirty(): boolean {
    return this.commentsPanel()?.dirty() ?? false;
  }

  private startEditing(): void {
    const page = this.page();
    if (page) {
      this.submitted.set(false);
      this.remote.set(null);
      this.draft.set({ title: page.title, body: page.body });
      afterNextRender(() => this.revealEditorTop(), { injector: this.injector });
    }
  }

  /**
   * Opened from far down the page, the editor starts with its title and tools above the screen:
   * its top comes into view, the page's header with it.
   */
  private revealEditorTop(): void {
    const article = this.host.nativeElement.querySelector<HTMLElement>(
      '[data-testid="kn-doc-page"]',
    );
    const padding = parseFloat(
      getComputedStyle(this.document.documentElement).scrollPaddingBlockStart,
    );
    if (article && article.getBoundingClientRect().top < (padding || 0)) {
      article.scrollIntoView({ block: 'start' });
    }
  }

  protected setTitle(title: string): void {
    this.draft.update((draft) => draft && { ...draft, title });
  }

  protected setBody(body: string): void {
    this.draft.update((draft) => draft && { ...draft, body });
  }

  protected addReference(reference: DocReference): void {
    this.found.update((found) => mergeReferences(found, [reference]));
  }

  protected insertInEditor(markdown: string): void {
    this.editorView()?.insert(markdown);
  }

  protected cancel(): void {
    if (!this.dirty()) {
      this.closeEditor();
      return;
    }
    confirmDiscard(this.dialogs, this.transloco).subscribe(() => this.closeEditor());
  }

  /** Leaves the whole-page editor back to the page. */
  private closeEditor(): void {
    this.leaveEditor();
    if (this.writeMode()) {
      this.focusAfterRender('kn-doc-page-source-button');
    }
  }

  /** Drops the edits for the version saved by someone else. */
  protected reloadDraft(): void {
    const page = this.page();
    if (page) {
      this.read(page.id, (fresh) => this.draft.set({ title: fresh.title, body: fresh.body }));
    }
  }

  protected save(baseVersion?: number): void {
    const page = this.page();
    const draft = this.draft();
    const target = this.target();
    if (!page || !draft || target === null || this.saving()) {
      return;
    }
    this.submitted.set(true);
    if (this.titleError() !== null || this.bodyError() !== null) {
      this.editorView()?.focusTitle();
      return;
    }
    if (!this.dirty()) {
      this.closeEditor();
      return;
    }
    this.saving.set(true);
    const request = this.api.updatePage(target, page.id, {
      title: draft.title.trim(),
      body: draft.body,
      baseVersion: baseVersion ?? page.version,
    });
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.page.set(saved);
        this.store.upsert(nodeOf(saved));
        this.closeEditor();
        this.notify('docs.page.saved', 'positive', { title: saved.title });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (apiError(error).code === 'DOC_PAGE_CONFLICT') {
          this.resolveConflict(error);
        } else {
          this.fail('docs.page.saveFailed', error);
        }
      },
    });
  }

  private resolveConflict(error: unknown): void {
    const currentVersion = conflictVersion(error);
    const actor = this.remote()?.actor ?? null;
    this.dialogs
      .open<DocConflictChoice>(CONFLICT, {
        label: this.transloco.translate('docs.page.conflictTitle'),
        size: 'm',
        data: { actor, currentVersion } satisfies DocConflictData,
      })
      .subscribe((choice) => {
        if (choice === 'overwrite') {
          this.save(currentVersion);
          return;
        }
        if (choice === 'copy') {
          this.copyDraft();
        }
        this.reloadDraft();
      });
  }

  private copyDraft(): void {
    this.copyText(this.draft()?.body ?? '', 'docs.page.copied');
  }

  private copyText(text: string, copiedKey: string): void {
    const clipboard = this.document.defaultView?.navigator.clipboard;
    const copied = clipboard ? clipboard.writeText(text) : Promise.reject(new Error('clipboard'));
    copied.then(
      () => this.notify(copiedKey, 'info'),
      () => this.notify('docs.page.copyFailed', 'warning'),
    );
  }

  private leaveEditor(): void {
    this.draft.set(null);
    this.submitted.set(false);
    this.remote.set(null);
  }

  private load(target: DocTarget, pageId: number, showLoading = true): void {
    if (showLoading) {
      this.state.set('loading');
    }
    this.api.getPage(target, pageId).subscribe({
      next: (page) => {
        if (this.pageId() === pageId) {
          this.syncNode(page);
          this.page.set(page);
          this.state.set('ready');
        }
      },
      error: (error: unknown) => {
        if (this.pageId() === pageId) {
          if (isGone(error)) {
            this.page.set(null);
            this.leaveEditor();
            this.drafts.set([]);
          }
          if (isGone(error) || showLoading) {
            this.state.set(isGone(error) ? 'missing' : 'failed');
          }
        }
      },
    });
  }

  private read(pageId: number, then: (page: DocPage) => void): void {
    const target = this.target();
    if (target === null) {
      return;
    }
    this.api.getPage(target, pageId).subscribe({
      next: (page) => {
        this.syncNode(page);
        this.page.set(page);
        this.remote.set(null);
        then(page);
      },
      error: (error: unknown) => {
        if (isGone(error)) {
          this.page.set(null);
          this.leaveEditor();
          this.drafts.set([]);
          this.state.set('missing');
        } else {
          this.fail('docs.page.loadFailed', error);
        }
      },
    });
  }

  /** The tree row takes the page as read, so that the two agree on the last change. */
  private syncNode(page: DocPage): void {
    const node = this.store.find(page.id);
    if (node && node.updatedAt !== page.updatedAt) {
      this.store.upsert(nodeOf(page));
    }
  }

  /** While editing, a save by someone else raises the "changed by" notice; a deletion closes. */
  private onEvent(event: KanopEvent, target: DocTarget): void {
    const page = this.page();
    if (!page || event.id !== page.id) {
      return;
    }
    if (event.change === 'deleted') {
      const title = page.title;
      this.page.set(null);
      this.leaveEditor();
      this.drafts.set([]);
      this.state.set('missing');
      this.container.actorName(event.actorId).subscribe((actor) =>
        this.notifications
          .open(
            this.transloco.translate(actor ? 'live.deletedBy' : 'live.deleted', {
              item: title,
              user: actor,
            }),
            { appearance: 'warning' },
          )
          .subscribe(),
      );
      return;
    }
    if (event.change === 'updated' && this.editing()) {
      this.container.actorName(event.actorId).subscribe((actor) => {
        if (this.editing()) {
          this.remote.set({ actor });
        }
      });
    }
  }

  private notify(key: string, appearance: string, params?: Record<string, unknown>): void {
    this.notifications.open(this.transloco.translate(key, params), { appearance }).subscribe();
  }

  private fail(labelKey: string, error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), {
        appearance: 'negative',
        label: this.transloco.translate(labelKey),
      })
      .subscribe();
  }
}

/** The version a 409 `DOC_PAGE_CONFLICT` names: the page as saved now. */
function conflictVersion(error: unknown): number {
  return (apiError(error) as { currentVersion?: number }).currentVersion ?? 0;
}
