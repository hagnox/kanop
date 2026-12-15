// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TUI_BREAKPOINT,
  TuiButton,
  TuiDialogService,
  TuiError,
  TuiHint,
  TuiInput,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiFade, TuiTabs, TuiTextarea } from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { debounceTime } from 'rxjs';
import { DocContainer } from '../../../../../core/docs/doc-container';
import { DocAttachment, DocPage, DocReference } from '../../../../../model/doc';
import { DetailsTab } from '../../../../../shared/details-tab/details-tab';
import { headingLines } from '../../../../../shared/markdown-view/markdown-render';
import { MarkdownView } from '../../../../../shared/markdown-view/markdown-view';
import { DocTreeStore } from '../../doc-tree-store';
import { DOC_TITLE_MAX } from '../../doc-title-dialog/doc-title-dialog';
import { DocDiagramButton } from '../doc-diagram-button/doc-diagram-button';
import { drawingIds } from '../doc-page-attachments/doc-page-attachments';
import {
  DocReferencePicker,
  DocReferencePickerData,
} from '../doc-reference-picker/doc-reference-picker';
import { MarkdownAction, TextEdit, insertBlock, insertInline, markdownEdit } from './markdown-edit';

const PICKER = new PolymorpheusComponent(DocReferencePicker);
export const PREVIEW_DELAY_MS = 150;
/**
 * An editor sits in the page's column (about 688 px at 1280 px with the sidebar open): side by
 * side, Mermaid sources and the Markdown help wrapped on every line. It splits only wider.
 */
const SPLIT_MIN_WIDTH = 900;
/** Room above a heading the preview scrolls to, so that it does not touch the pane's edge. */
const PREVIEW_HEADING_GAP = 8;
let nextId = 0;

interface Tool {
  action: MarkdownAction;
  icon: string;
  /** Key with Ctrl (Cmd on macOS), shown in the hint. */
  key?: string;
}

const TOOLS: readonly Tool[] = [
  { action: 'heading', icon: '@tui.heading' },
  { action: 'bold', icon: '@tui.bold', key: 'B' },
  { action: 'italic', icon: '@tui.italic', key: 'I' },
  { action: 'bulletList', icon: '@tui.list' },
  { action: 'numberedList', icon: '@tui.list-ordered' },
  { action: 'link', icon: '@tui.link', key: 'K' },
  { action: 'code', icon: '@tui.code' },
  { action: 'table', icon: '@tui.table' },
  { action: 'mermaid', icon: '@tui.workflow' },
];

const SHORTCUTS: Readonly<Record<string, MarkdownAction>> = { b: 'bold', i: 'italic', k: 'link' };

/**
 * The Markdown source of a page with its toolbar and a live preview: side by side when the editor
 * is wide enough, behind Write / Preview tabs otherwise. The preview is the page view's own renderer.
 */
@Component({
  imports: [
    DetailsTab,
    DocDiagramButton,
    ReactiveFormsModule,
    MarkdownView,
    TranslocoPipe,
    TuiButton,
    TuiError,
    TuiFade,
    TuiHint,
    TuiInput,
    TuiLabel,
    TuiTabs,
    TuiTextarea,
    TuiTextfield,
  ],
  selector: 'kn-doc-page-editor',
  styleUrl: './doc-page-editor.scss',
  templateUrl: './doc-page-editor.html',
})
export class DocPageEditor {
  private readonly document = inject(DOCUMENT);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly store = inject(DocTreeStore);
  private readonly breakpoint = inject(TUI_BREAKPOINT);
  private readonly container = inject(DocContainer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly page = input.required<DocPage>();
  readonly title = model.required<string>();
  readonly body = model.required<string>();
  /** Items cited by the source that the preview links. */
  readonly references = input<readonly DocReference[]>([]);
  /** Only one section of the page is edited: the title stays as it is. */
  readonly sectionMode = input(false);
  /** Markdown shown in the preview before the source: a new section's heading, typed apart. */
  readonly previewLead = input('');
  /** Off when another field of the form takes the focus first. */
  readonly autofocus = input(true);
  readonly titleError = input<string | null>(null);
  readonly bodyError = input<string | null>(null);
  /** URL of `attachment:<id>` in the preview. */
  readonly attachmentUrl = input<((id: number) => string) | null>(null);
  /** The page's attachments, for the diagram button (it adds the diagrams it saves). */
  readonly attachments = model<readonly DocAttachment[]>([]);
  protected readonly drawings = computed(() => drawingIds(this.attachments()));
  /** Ctrl+S in the editor. */
  readonly save = output<void>();
  /** A reference chosen in the picker, so that the preview links it at once. */
  readonly picked = output<DocReference>();

  private readonly source = viewChild<ElementRef<HTMLTextAreaElement>>('source');
  /** What sticks under the page header: the toolbar, the tabs when not side by side, a notice. */
  readonly top = viewChild<ElementRef<HTMLElement>>('top');
  private readonly previewPane = viewChild<ElementRef<HTMLElement>>('preview');
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  /**
   * The preview heading last brought into view for the cursor, -1 for the top; null when the next
   * cursor move scrolls whatever the section.
   */
  private followed: number | null = null;
  /** Source lines of the headings, parsed when the text changes rather than at each key. */
  private readonly sourceHeadings = computed(() => headingLines(this.body()));
  private readonly leadHeadings = computed(() => headingLines(this.previewLead()).length);

  protected readonly tools = TOOLS;
  protected readonly titleMax = DOC_TITLE_MAX;
  /** Unique per editor: several sections of a page can be open at once. */
  protected readonly uid = `kn-doc-editor-${++nextId}`;
  /** The editor's own width: an editor inside a page column has less room than the screen. */
  private readonly width = signal(Infinity);
  protected readonly wide = computed(
    () => this.breakpoint() === 'desktopLarge' && this.width() >= SPLIT_MIN_WIDTH,
  );
  /** Narrow screens: 0 = Write, 1 = Preview. */
  protected readonly tab = signal(0);
  protected readonly shortcutKey = /Mac|iPhone|iPad/.test(
    this.document.defaultView?.navigator.platform ?? '',
  )
    ? '⌘'
    : 'Ctrl+';
  private readonly preview = toSignal(
    toObservable(this.body).pipe(debounceTime(PREVIEW_DELAY_MS)),
    { initialValue: null },
  );
  /** The source as typed until the first pause, then as of the last pause. */
  protected readonly previewSource = computed(() =>
    [this.previewLead(), this.preview() ?? this.body()].filter((part) => part.trim()).join('\n\n'),
  );

  /** The source is hidden behind the Preview tab: the toolbar has nothing to act on. */
  protected readonly toolsOff = computed(() => !this.wide() && this.tab() === 1);
  protected readonly projectKey = computed(() => this.container.key() ?? 'KAN');
  /** A space has pages only: its help names the page references alone. */
  protected readonly helpKey =
    this.container.kind === 'space' ? 'spaces.editorHelp' : 'docs.editor.help';

  protected readonly titleControl = new FormControl('', { nonNullable: true });
  protected readonly bodyControl = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => sync(this.titleControl, this.title()));
    effect(() => sync(this.bodyControl, this.body()));
    effect(() => {
      // A rerendered preview may have moved its headings: the next cursor move scrolls again.
      this.previewSource();
      this.followed = null;
    });
    this.titleControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((title) => this.title.set(title));
    this.bodyControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((body) => this.body.set(body));
    afterNextRender(() => {
      if (this.autofocus()) {
        this.source()?.nativeElement.focus({ preventScroll: true });
      }
    });
    if (typeof ResizeObserver !== 'undefined') {
      // Zero while out of the document (an inline editor during a page render): not a real width.
      const observer = new ResizeObserver(([entry]) => {
        if (entry.contentRect.width > 0) {
          this.width.set(entry.contentRect.width);
        }
      });
      observer.observe(this.host.nativeElement);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  /** After a refused save: the title is the only field that can be invalid and empty. */
  focusTitle(): void {
    this.titleInput()?.nativeElement.focus();
  }

  protected hint(tool: Tool): string {
    const label = this.transloco.translate(`docs.editor.tools.${tool.action}`);
    return tool.key ? `${label} (${this.shortcutKey}${tool.key})` : label;
  }

  protected apply(action: MarkdownAction): void {
    const area = this.source()?.nativeElement;
    if (!area) {
      return;
    }
    const words = this.transloco.translateObject('docs.editor.placeholders');
    this.write(
      area,
      markdownEdit(action, area.value, area.selectionStart, area.selectionEnd, words),
    );
  }

  protected pickReference(): void {
    const target = this.store.target();
    if (target === null) {
      return;
    }
    // The dialog gives the focus back to what had it: the source, where the reference goes.
    this.source()?.nativeElement.focus();
    this.dialogs
      .open<DocReference>(PICKER, {
        label: this.transloco.translate('docs.editor.referenceTitle'),
        size: 's',
        data: {
          target,
          projectType: this.store.projectType(),
          pages: this.store.pages(),
        } satisfies DocReferencePickerData,
      })
      .subscribe((reference) => {
        this.picked.emit(reference);
        this.insert(reference.reference);
      });
  }

  /** Puts text at the cursor of the source (a reference, a diagram's or an attachment's image). */
  insert(text: string): void {
    // Below 1280 px the source may be behind the Preview tab: the text goes where it is shown.
    this.tab.set(0);
    const area = this.source()?.nativeElement;
    if (area) {
      this.write(area, insertInline(area.value, area.selectionStart, area.selectionEnd, text));
    }
  }

  /** Puts a block (a diagram's image) at the cursor, on lines of its own. */
  insertBlock(text: string): void {
    this.tab.set(0);
    const area = this.source()?.nativeElement;
    if (area) {
      this.write(area, insertBlock(area.value, area.selectionStart, area.selectionEnd, text));
    }
  }

  /**
   * Side by side, the preview shows the section the cursor is in: its heading goes to the top of
   * the preview when the cursor enters another section, and the reader's own scrolling of the
   * preview is left alone while it stays in the same one.
   */
  protected followCursor(): void {
    const area = this.source()?.nativeElement;
    const pane = this.previewPane()?.nativeElement;
    if (!area || !pane || !this.wide()) {
      return;
    }
    const line = area.value.slice(0, area.selectionStart).split('\n').length - 1;
    const before = this.sourceHeadings().filter((start) => start <= line).length;
    const index = before === 0 ? -1 : this.leadHeadings() + before - 1;
    if (index === this.followed) {
      return;
    }
    const heading = index < 0 ? null : pane.querySelectorAll('h1, h2, h3, h4, h5, h6')[index];
    if (index >= 0 && !heading) {
      return;
    }
    this.followed = index;
    const top = heading
      ? heading.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop
      : 0;
    pane.scrollTo({ top: Math.max(0, top - PREVIEW_HEADING_GAP) });
  }

  /** Tabbing to a tool past the edge of the scrolling row brings it into view. */
  protected revealTool(event: FocusEvent): void {
    (event.target as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      this.save.emit();
      return;
    }
    const action = SHORTCUTS[key];
    if (action) {
      event.preventDefault();
      this.apply(action);
    }
  }

  /**
   * Through the browser's editing command when it has one, so that Ctrl+Z undoes the toolbar like
   * typing; otherwise the value is replaced and an `input` event tells the form.
   */
  private write(area: HTMLTextAreaElement, edit: TextEdit): void {
    area.focus();
    area.setSelectionRange(edit.start, edit.end);
    const done =
      typeof this.document.execCommand === 'function' &&
      this.document.execCommand('insertText', false, edit.text);
    if (!done || area.value.slice(edit.start, edit.start + edit.text.length) !== edit.text) {
      area.setRangeText(edit.text, edit.start, edit.end);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    area.setSelectionRange(edit.selectionStart, edit.selectionEnd);
  }
}

function sync(control: FormControl<string>, value: string): void {
  if (control.value !== value) {
    control.setValue(value, { emitEvent: false });
  }
}
