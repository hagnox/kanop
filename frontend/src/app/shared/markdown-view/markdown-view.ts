// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, LocationStrategy } from '@angular/common';
import {
  ApplicationRef,
  Component,
  ComponentRef,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  Injector,
  SecurityContext,
  afterNextRender,
  afterRenderEffect,
  createComponent,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, UrlTree } from '@angular/router';
import {
  TranslocoPipe,
  TranslocoService,
  translateObjectSignal,
  translateSignal,
} from '@jsverse/transloco';
import { TUI_DARK_MODE, TuiButton } from '@taiga-ui/core';
import {
  MERMAID_INVALID,
  MermaidFailure,
  MermaidRenderer,
  MermaidResult,
} from '../../core/docs/mermaid-renderer';
import { DocReference } from '../../model/doc';
import { DiagramNotice } from './diagram-notice/diagram-notice';
import { MarkdownEditButton } from './edit-button/edit-button';
import { docReferenceLink } from './doc-reference-link';
import {
  APP_LINK_CLASS,
  DIAGRAM_CLASS,
  ATTACHMENT_CLASS,
  FENCE_CLASS,
  MermaidFence,
  SECTION_HEADING_CLASS,
  DIAGRAM_NOTICE_CLASS,
  diagramFailureClass,
  HEADING_ID_PREFIX,
  DiagramKind,
  REFERENCE_CLASS,
  TABLE_CLASS,
  diagramKind,
  diagramTitle,
  headingIds,
  markedNumber,
  mermaidFences,
  mermaidSources,
  renderMarkdown,
} from './markdown-render';
import {
  InlineParts,
  MarkdownOpenPart,
  MarkdownPartContext,
  overlaps,
  pageElements,
} from './inline-parts';
import { INTRO_BLOCK_CLASS, SECTION_BLOCK_CLASS, wrapSections } from './section-outline';

/** A heading of the rendered page, as the page's outline lists it. */
export interface MarkdownHeading {
  /** The element id, `HEADING_ID_PREFIX` included. */
  readonly id: string;
  readonly text: string;
  /** 1 to 6, as the Markdown wrote it. */
  readonly level: number;
}

/** Where a new section goes: after the intro or a heading's section, or at the end of the page. */
export interface MarkdownSectionSpot {
  readonly after: { readonly anchor: string; readonly intro: boolean } | null;
  /** The level offered first: the one of the section it follows. */
  readonly level: number;
}

/** A page with no heading gets level 2 sections: level 1 is the page title's. */
const DEFAULT_SECTION_LEVEL = 2;

const NO_DIAGRAMS: ReadonlyMap<string, MermaidResult> = new Map();
const FAILURES: readonly MermaidFailure['failure'][] = ['invalid', 'timeout', 'unavailable'];

/** How long the edit buttons mounted as write mode begins fade in (edit-button.scss), and a bit more. */
const ENTERING_MS = 300;

/** Holds a mermaid diagram and, above it, its edit button in write mode. */
const DIAGRAM_FRAME_CLASS = 'kn-md-diagram-frame';

/** Blocks that scroll sideways when wider than the text: diagrams, code and tables. */
const WIDE_BLOCKS = `.${DIAGRAM_CLASS}, pre, .${TABLE_CLASS}`;

/** On a wide diagram: part of it is hidden before (`_start`) or after (`_end`) what is shown. */
const WIDE_HIDDEN_START = 'kn-md-wide_hidden-start';
const WIDE_HIDDEN_END = 'kn-md-wide_hidden-end';

function markHiddenEdges(block: Element): void {
  const start = block.scrollLeft > 1;
  const end = block.scrollLeft + block.clientWidth < block.scrollWidth - 1;
  block.classList.toggle(WIDE_HIDDEN_START, start);
  block.classList.toggle(WIDE_HIDDEN_END, end);
}

const onWideScroll = (event: Event): void => markHiddenEdges(event.target as Element);

/**
 * Sanitised Markdown: raw HTML is shown as text, the output goes through DOMPurify and then
 * Angular's own sanitizer. Known references become links, ```mermaid fences become diagrams when
 * the renderer draws them.
 */
@Component({
  imports: [TranslocoPipe, TuiButton],
  selector: 'kn-markdown-view',
  styleUrl: './markdown-view.scss',
  templateUrl: './markdown-view.html',
  host: {
    '(click)': 'follow($event)',
    '[class.kn-md_entering]': 'entering()',
    '(keydown)': 'scrollWide($event)',
    '(focusin)': 'trackFocus($event)',
    '(focusout)': 'leaveFocus($event)',
    // A press on plain text moves the focus to the body without any focus event.
    '(document:pointerdown)': 'pressed($event)',
  },
})
export class MarkdownView {
  readonly source = input.required<string>();
  /** Items the source cites that the reader can open (page DTO or resolve endpoint). */
  readonly references = input<readonly DocReference[]>([]);
  /** URL of `attachment:<id>`; without it, attachment links and images are left out. */
  readonly attachmentUrl = input<((id: number) => string) | null>(null);
  /** Attachment ids that are draw.io diagrams. */
  readonly drawings = input<ReadonlySet<number>>(new Set());
  /**
   * Off for a preview shown inside a page: its headings would take the ids of the page's own.
   */
  readonly headingAnchors = input(true);
  /** The headings once rendered with their ids, after each render. */
  readonly headings = output<readonly MarkdownHeading[]>();
  /**
   * Write mode: each section is outlined under the pointer or the focus, and its heading gets a
   * button to edit it, which emits the heading's anchor. The intro gets one too.
   */
  readonly sectionEdit = input(false);
  /** A section to edit: the anchor of its heading (its id without the prefix). */
  readonly editSection = output<string>();
  /** The intro to edit: the text before the first heading. */
  readonly editIntro = output<void>();
  /** Write mode: a button after each section and one at the end of the page add a section there. */
  readonly sectionAdd = input(false);
  readonly addSection = output<MarkdownSectionSpot>();
  /** Each mermaid diagram gets a button to edit its source, which emits its fence. */
  readonly diagramEdit = input(false);
  /**
   * The edit buttons fade in when write mode begins, not each time a render (a save, a cancel, a
   * colleague's change) mounts them again: a fade on every render looked like a flicker.
   */
  protected readonly entering = signal(false);
  readonly editDiagram = output<MermaidFence>();
  /** Each draw.io diagram gets a button to edit it, which emits its attachment id. */
  readonly drawingEdit = input(false);
  readonly editDrawing = output<number>();
  /**
   * Editors shown in the page: each in place of its section's content, after the section it adds
   * to, or after the page. A section that overlaps one of them (the same, a parent, a sub-section)
   * keeps its buttons, disabled with the reason.
   */
  readonly openParts = input<readonly MarkdownOpenPart[]>([]);
  /** The editor of an open part, given its key. */
  readonly partTemplate = input<TemplateRef<MarkdownPartContext> | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private pendingFocus: string | null = null;
  /**
   * The element with an id (a heading reached from the outline or after an edit) that has the
   * focus. A diagram drawn late renders the page again and replaces it: the focus then goes to its
   * replacement. Kept on a blur to nowhere: the browser blurs a node when it is moved or removed.
   */
  protected focused: { id: string; element: Element } | null = null;
  /** The same for an edit button, which has no id: it is found again by its key. */
  private focusedButton: { key: string; element: Element } | null = null;
  /** Mounted edit buttons by their key (the test id the caller gave them). */
  private readonly editButtons = new Map<string, HTMLElement>();
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly location = inject(LocationStrategy);
  private readonly mermaid = inject(MermaidRenderer);
  private readonly dark = inject(TUI_DARK_MODE);
  private readonly appRef = inject(ApplicationRef);
  private readonly transloco = inject(TranslocoService);
  private readonly environment = inject(EnvironmentInjector);
  private readonly injector = inject(Injector);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly parts = new InlineParts(this.appRef, this.document);
  protected readonly endOpen = computed(() =>
    this.openParts().some((part) => part.place === 'end'),
  );
  private readonly diagramName = translateSignal('docs.markdown.diagram');
  private readonly diagramKinds = translateObjectSignal('docs.markdown.kinds');
  private readonly imageMissing = translateSignal('docs.markdown.imageMissing');
  private readonly diagramScroll = translateSignal('docs.mermaid.scroll');
  private readonly codeScroll = translateSignal('docs.markdown.codeScroll');
  private readonly tableScroll = translateSignal('docs.markdown.tableScroll');
  private readonly scrollLabels = computed(() => ({
    diagram: this.diagramScroll(),
    code: this.codeScroll(),
    table: this.tableScroll(),
  }));

  private readonly links = computed(
    () =>
      new Map<string, UrlTree>(
        this.references().map((reference) => {
          const link = docReferenceLink(reference);
          return [
            reference.reference,
            this.router.createUrlTree(link.commands, { queryParams: link.queryParams }),
          ];
        }),
      ),
  );
  private readonly sources = computed(() => mermaidSources(this.source()), {
    equal: (a, b) => a.length === b.length && a.every((source, i) => source === b[i]),
  });
  private readonly diagrams = signal(NO_DIAGRAMS);

  protected readonly html = computed(() => {
    const links = this.links();
    const name = this.diagramName();
    // Read here so that the text follows a language switch.
    const missing = this.imageMissing();
    const kinds = this.diagramKinds() as Partial<Record<DiagramKind, string>>;
    return renderMarkdown(this.source(), {
      references: this.references(),
      referenceHref: (reference) =>
        this.location.prepareExternalUrl(this.router.serializeUrl(links.get(reference.reference)!)),
      attachmentUrl: this.attachmentUrl(),
      drawings: this.drawings(),
      diagrams: this.diagrams(),
      // A diagram's own accTitle says what it shows; else its kind tells diagrams apart a little.
      diagramAlt: (source) => {
        const kind = diagramKind(source);
        return diagramTitle(source) ?? (kind && kinds[kind]) ?? name;
      },
      imageMissing: (label) =>
        label ? this.transloco.translate('docs.markdown.imageMissingNamed', { label }) : missing,
    });
  });
  // The app sanitizer shows a plain string as text, so this HTML, cleaned by DOMPurify, gets
  // Angular's own HTML sanitizing here and is then bound as trusted.
  protected readonly trustedHtml = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(
      this.sanitizer.sanitize(SecurityContext.HTML, this.html()) ?? '',
    ),
  );

  constructor() {
    let editable = false;
    effect((onCleanup) => {
      const now = this.sectionEdit() || this.sectionAdd() || this.diagramEdit();
      const entered = now && !editable;
      editable = now;
      if (!entered) {
        return;
      }
      this.entering.set(true);
      const timer = setTimeout(() => this.entering.set(false), ENTERING_MS);
      onCleanup(() => {
        clearTimeout(timer);
        this.entering.set(false);
      });
    });
    effect((onCleanup) => {
      const sources = this.sources();
      const theme = this.dark() ? 'dark' : 'light';
      if (sources.length === 0) {
        this.diagrams.set(NO_DIAGRAMS);
        return;
      }
      let current = true;
      onCleanup(() => (current = false));
      // Each diagram shows as soon as it is drawn: one that runs to its time limit holds back only
      // itself. Until then a diagram keeps its previous image (theme switch) or its code.
      this.diagrams.update(
        (shown) => new Map([...shown].filter(([source]) => sources.includes(source))),
      );
      for (const source of sources) {
        void untracked(() => this.mermaid.render(source, theme))
          .catch((): MermaidResult => MERMAID_INVALID)
          .then((result) => {
            if (current) {
              this.diagrams.update((shown) => new Map(shown).set(source, result));
            }
          });
      }
    });
    // Ids are set on the DOM: both sanitisers drop the `id` attribute from the bound HTML.
    afterRenderEffect(() => {
      this.html();
      const headings = pageElements(this.host.nativeElement, 'h1, h2, h3, h4, h5, h6');
      if (!this.headingAnchors()) {
        return;
      }
      const ids = headingIds(headings.map((heading) => heading.textContent ?? ''));
      headings.forEach((heading, i) => (heading.id = ids[i]));
      this.headings.emit(
        headings.map((heading, i) => ({
          id: ids[i],
          text: heading.textContent?.trim() ?? '',
          level: Number(heading.tagName.slice(1)),
        })),
      );
    });
    afterRenderEffect((onCleanup) => {
      this.html();
      const root = this.host.nativeElement;
      const notices = [...root.querySelectorAll(`.${DIAGRAM_NOTICE_CLASS}`)].map((element) =>
        this.mountNotice(element),
      );
      const unwatch = this.watchOverflow([...root.querySelectorAll(WIDE_BLOCKS)]);
      // In both modes, so that switching moves no text: write mode only styles the blocks.
      const page = root.querySelector<HTMLElement>('.kn-md')!;
      const unwrap = wrapSections(page);
      const parts = this.openParts();
      this.parts.sync(parts, this.partTemplate());
      const taken = this.parts.place(page, parts);
      const open = new Open(parts, taken);
      const buttons = [
        ...(this.sectionEdit()
          ? [...this.mountIntroButton(root, open), ...this.mountSectionButtons(root, open)]
          : []),
        ...(this.sectionAdd() ? this.mountAddButtons(root, open) : []),
        ...(this.diagramEdit() ? this.mountDiagramButtons(root) : []),
        ...(this.drawingEdit() ? this.mountDrawingButtons(root) : []),
      ];
      this.refocusReplaced();
      this.focusPending();
      onCleanup(() => {
        this.parts.detach();
        // A button that had the focus gets it back once mounted again (a diagram drawn late).
        const focused = this.document.activeElement;
        for (const [key, element] of this.editButtons) {
          if (focused && element.contains(focused)) {
            this.pendingFocus ??= key;
          }
        }
        this.editButtons.clear();
        notices.forEach((notice) => notice.destroy());
        buttons.forEach((button) => {
          button.destroy();
          button.location.nativeElement.remove();
        });
        root
          .querySelectorAll(`.${DIAGRAM_FRAME_CLASS}`)
          .forEach((frame) => frame.replaceWith(...frame.childNodes));
        unwatch();
        unwrap();
      });
    });
    inject(DestroyRef).onDestroy(() => this.parts.destroy());
  }

  /**
   * Puts the focus on an edit button once it is on screen, as after saving the part it edits:
   * the page renders again, and a diagram is drawn some time later. The button on screen now
   * is about to be replaced, so it is not the one to focus.
   */
  focusEditButton(key: string): void {
    this.pendingFocus = key;
    afterNextRender(() => this.focusPending(), { injector: this.injector });
  }

  protected trackFocus(event: FocusEvent): void {
    const target = event.target as Element;
    this.focused = target.id ? { id: target.id, element: target } : null;
    const key = [...this.editButtons].find(([, button]) => button.contains(target))?.[0];
    this.focusedButton = key ? { key, element: target } : null;
    this.parts.track(target);
  }

  /** The focus went to another element, inside or outside the page. */
  protected leaveFocus(event: FocusEvent): void {
    if (event.relatedTarget) {
      this.forgetFocus();
    }
  }

  protected forgetFocus(): void {
    this.focused = null;
    this.focusedButton = null;
    this.parts.track(null);
  }

  protected pressed(event: PointerEvent): void {
    this.focused = null;
    this.focusedButton = null;
    this.parts.release(event.target);
  }

  private refocusReplaced(): void {
    const focused = this.focused;
    const active = this.document.activeElement;
    if (active && active !== this.document.body) {
      return;
    }
    if (this.focusedButton && !this.focusedButton.element.isConnected) {
      this.pendingFocus ??= this.focusedButton.key;
    }
    if (!focused) {
      return;
    }
    const element = this.document.getElementById(focused.id);
    if (element && element !== focused.element && this.host.nativeElement.contains(element)) {
      element.tabIndex = -1;
      element.focus({ preventScroll: true });
    }
  }

  private focusPending(): void {
    if (!this.pendingFocus) {
      return;
    }
    // Never take the focus from what the reader moved on to, e.g. a comment being typed.
    if (!this.focusIsFree()) {
      this.pendingFocus = null;
      return;
    }
    const button = this.editButtons.get(this.pendingFocus)?.querySelector('button');
    if (!button) {
      return;
    }
    button.focus({ preventScroll: true });
    if (this.document.activeElement?.closest('tui-dialog')) {
      // A closing dialog keeps the focus until it is gone.
      afterNextRender(() => this.focusPending(), { injector: this.injector });
    } else {
      this.pendingFocus = null;
    }
  }

  private focusIsFree(): boolean {
    const focused = this.document.activeElement;
    return !focused || focused === this.document.body || focused.closest('tui-dialog') !== null;
  }

  // The notice is a component: the bound HTML can only hold plain, sanitised markup.
  private mountNotice(hostElement: Element): ComponentRef<DiagramNotice> {
    const notice = createComponent(DiagramNotice, {
      environmentInjector: this.environment,
      hostElement,
    });
    const failure = FAILURES.find((kind) =>
      hostElement.classList.contains(diagramFailureClass(kind)),
    );
    notice.setInput('failure', failure ?? 'invalid');
    this.appRef.attachView(notice.hostView);
    notice.changeDetectorRef.detectChanges();
    return notice;
  }

  /**
   * The button sits inside its heading, so the heading is named by its own text: otherwise the
   * button's name would be read as part of every heading.
   */
  private mountSectionButtons(root: HTMLElement, open: Open): ComponentRef<MarkdownEditButton>[] {
    return pageElements(root, `.${SECTION_HEADING_CLASS}`).flatMap((heading) => {
      const block = heading.parentElement!;
      if (open.editing(block)) {
        return [];
      }
      const text = heading.textContent?.trim() ?? '';
      heading.setAttribute('aria-label', text);
      const anchor = heading.id.slice(HEADING_ID_PREFIX.length);
      const button = this.mountButton(
        'kn-md-section-edit',
        this.transloco.translate('docs.page.editSection', { section: text }),
        `kn-markdown-section-edit-${anchor}`,
        () => this.editSection.emit(anchor),
        null,
        this.transloco.translate('docs.page.editSectionShort'),
      );
      this.block(button, open.blocks(block), 'docs.page.sectionBlocked');
      heading.append(button.location.nativeElement);
      return [button];
    });
  }

  /** First in the intro, so it is reached before the text it edits; the text flows around it. */
  private mountIntroButton(root: HTMLElement, open: Open): ComponentRef<MarkdownEditButton>[] {
    const [intro] = pageElements(root, `.${INTRO_BLOCK_CLASS}`);
    if (!intro || open.editing(intro)) {
      return [];
    }
    const button = this.mountButton(
      'kn-md-intro-edit',
      this.transloco.translate('docs.page.editIntro'),
      'kn-markdown-intro-edit',
      () => this.editIntro.emit(),
    );
    this.block(button, open.blocks(intro), 'docs.page.sectionBlocked');
    intro.prepend(button.location.nativeElement);
    return [button];
  }

  /**
   * Between a section and the next one, so not after the last section of the page: the button at
   * the end of the page adds there. A section that ends with its last sub-section shares that
   * place: its own button is the one there, since it names the section that ends. The button is
   * mounted first in the next section, to sit in the gap above its heading, and comes in the tab
   * order between the two sections.
   */
  private mountAddButtons(root: HTMLElement, open: Open): ComponentRef<MarkdownEditButton>[] {
    return pageElements(root, `.${SECTION_BLOCK_CLASS}`).flatMap((block) => {
      // Not when the section being added sits there: its editor is the next element.
      const next = block.nextElementSibling;
      if (!next?.classList.contains(SECTION_BLOCK_CLASS) || open.adding(block)) {
        return [];
      }
      const intro = block.classList.contains(INTRO_BLOCK_CLASS);
      // Not the first child: the block may hold the add button of the section before it.
      const heading = intro ? null : block.querySelector(`:scope > .${SECTION_HEADING_CLASS}`);
      const anchor = heading?.id.slice(HEADING_ID_PREFIX.length) ?? '';
      // The edit button may already be in the heading: its name is set to the heading's own text.
      const section = heading?.getAttribute('aria-label') ?? heading?.textContent?.trim() ?? '';
      const spot: MarkdownSectionSpot = {
        after: { anchor, intro },
        level: heading ? Number(heading.tagName.slice(1)) : DEFAULT_SECTION_LEVEL,
      };
      const button = this.mountButton(
        'kn-md-section-add',
        intro
          ? this.transloco.translate('docs.page.addSectionAfterIntro')
          : this.transloco.translate('docs.page.addSectionAfter', { section }),
        intro ? 'kn-markdown-intro-add' : `kn-markdown-section-add-${anchor}`,
        () => this.addSection.emit(spot),
        this.transloco.translate('docs.page.addSection'),
      );
      button.setInput('icon', '@tui.plus');
      button.setInput('size', 'xs');
      this.block(button, open.blocks(block), 'docs.page.addBlocked');
      next.prepend(button.location.nativeElement);
      return [button];
    });
  }

  protected addAtEnd(): void {
    const headings = pageElements(this.host.nativeElement, `.${SECTION_HEADING_CLASS}`);
    const last = headings[headings.length - 1];
    this.addSection.emit({
      after: null,
      level: last ? Number(last.tagName.slice(1)) : DEFAULT_SECTION_LEVEL,
    });
  }

  /** Above each mermaid diagram, drawn or not, the button that opens its source. */
  private mountDiagramButtons(root: HTMLElement): ComponentRef<MarkdownEditButton>[] {
    const fences = mermaidFences(this.source());
    return pageElements(root, `.${FENCE_CLASS}`).flatMap((diagram) => {
      const index = markedNumber(diagram, FENCE_CLASS);
      const fence = fences[index];
      if (!fence) {
        return [];
      }
      const name = diagram.querySelector('img')?.alt || this.diagramName();
      const button = this.mountButton(
        'kn-md-diagram-edit',
        this.transloco.translate('docs.page.editDiagram', { number: index + 1, name }),
        `kn-markdown-diagram-edit-${index}`,
        () => this.editDiagram.emit(fence),
        this.transloco.translate('docs.page.editDiagramShort'),
      );
      const frame = this.document.createElement('div');
      frame.classList.add(DIAGRAM_FRAME_CLASS);
      diagram.before(frame);
      frame.append(button.location.nativeElement, diagram);
      return [button];
    });
  }

  /** Next to each draw.io diagram, the button that opens it in draw.io. */
  private mountDrawingButtons(root: HTMLElement): ComponentRef<MarkdownEditButton>[] {
    return pageElements<HTMLImageElement>(root, `.${ATTACHMENT_CLASS}`).map((image) => {
      const id = markedNumber(image, ATTACHMENT_CLASS);
      const button = this.mountButton(
        'kn-md-drawing-edit',
        this.transloco.translate('docs.page.editDrawing', {
          name: image.alt || this.diagramName(),
        }),
        `kn-markdown-drawing-edit-${id}`,
        () => this.editDrawing.emit(id),
      );
      image.after(button.location.nativeElement);
      return button;
    });
  }

  /** Disables a button whose section overlaps an open editor, with the reason as its hint. */
  private block(button: ComponentRef<MarkdownEditButton>, blocked: boolean, reason: string): void {
    button.setInput('blocked', blocked ? this.transloco.translate(reason) : null);
    button.changeDetectorRef.detectChanges();
  }

  private mountButton(
    css: string,
    label: string,
    testId: string,
    edit: () => void,
    text: string | null = null,
    hint: string | null = null,
  ): ComponentRef<MarkdownEditButton> {
    const hostElement = this.document.createElement('kn-markdown-edit-button');
    hostElement.classList.add(css);
    const button = createComponent(MarkdownEditButton, {
      environmentInjector: this.environment,
      hostElement,
    });
    button.setInput('label', label);
    button.setInput('testId', testId);
    button.setInput('text', text);
    button.setInput('hint', hint);
    button.instance.edit.subscribe(edit);
    this.appRef.attachView(button.hostView);
    button.changeDetectorRef.detectChanges();
    this.editButtons.set(testId, hostElement);
    return button;
  }

  /**
   * A diagram keeps its own size, code keeps its lines and a table its columns: each scrolls
   * sideways when wider than the text, and then becomes a named, focusable region so the
   * keyboard can scroll it. A wide diagram or table also marks the edges where part of it is
   * hidden, so the reader sees that it scrolls.
   */
  private watchOverflow(blocks: Element[]): () => void {
    if (blocks.length === 0 || typeof ResizeObserver === 'undefined') {
      return () => undefined;
    }
    const labels = this.scrollLabels();
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth) {
          const kind =
            target.tagName === 'PRE'
              ? 'code'
              : target.classList.contains(TABLE_CLASS)
                ? 'table'
                : 'diagram';
          target.setAttribute('tabindex', '0');
          target.setAttribute('role', 'region');
          target.setAttribute('aria-label', labels[kind]);
        } else {
          target.removeAttribute('tabindex');
          target.removeAttribute('role');
          target.removeAttribute('aria-label');
        }
        if (target.tagName !== 'PRE') {
          markHiddenEdges(target);
        }
      }
    });
    blocks.forEach((block) => observer.observe(block));
    const faded = blocks.filter((block) => block.tagName !== 'PRE');
    faded.forEach((block) => block.addEventListener('scroll', onWideScroll, { passive: true }));
    return () => {
      observer.disconnect();
      faded.forEach((block) => block.removeEventListener('scroll', onWideScroll));
    };
  }

  /**
   * Home, End and the page keys scroll a wide block sideways: the browser only scrolls it with
   * the arrow keys, a few pixels at a time.
   */
  protected scrollWide(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }
    const figure = event.target as Element;
    if (!figure.matches?.(WIDE_BLOCKS) || !figure.hasAttribute('tabindex')) {
      return;
    }
    const page = figure.clientWidth * 0.9;
    const left = {
      Home: 0,
      End: figure.scrollWidth,
      PageDown: figure.scrollLeft + page,
      PageUp: figure.scrollLeft - page,
    }[event.key];
    if (left !== undefined) {
      event.preventDefault();
      // Chromium runs the arrow keys' smooth scroll on the compositor: an instant scroll does not
      // stop it and its remaining distance is added afterwards. A smooth scroll replaces it.
      figure.scrollTo({ left, behavior: 'smooth' });
    }
  }

  /**
   * Reference and application links navigate inside the app (a modified click keeps the browser's
   * behaviour: new tab, new window), `#anchor` links scroll to their heading.
   */
  protected follow(event: MouseEvent): void {
    // Already followed by the preview of an editor open in this page.
    if (event.defaultPrevented) {
      return;
    }
    const anchor = (event.target as Element | null)?.closest('a');
    if (!anchor) {
      return;
    }
    const href = anchor.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      // Always handled here: under `<base href>` the browser would open the application root.
      event.preventDefault();
      this.scrollTo(href.slice(1));
      return;
    }
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    const target = anchor.classList.contains(REFERENCE_CLASS)
      ? this.links().get(anchor.textContent ?? '')
      : anchor.classList.contains(APP_LINK_CLASS)
        ? this.appPath(anchor.href)
        : undefined;
    if (target !== undefined) {
      event.preventDefault();
      void this.router.navigateByUrl(target);
    }
  }

  /** The router URL of an address under the document base, undefined outside it. */
  private appPath(href: string): string | undefined {
    const url = new URL(href);
    const base = new URL(this.document.baseURI);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
      return undefined;
    }
    return `/${url.pathname.slice(base.pathname.length)}${url.search}${url.hash}`;
  }

  private scrollTo(fragment: string): void {
    let name: string;
    try {
      name = decodeURIComponent(fragment);
    } catch {
      return;
    }
    const id = name.startsWith(HEADING_ID_PREFIX) ? name : HEADING_ID_PREFIX + name;
    for (const heading of this.host.nativeElement.querySelectorAll('[id]')) {
      if (heading.id === id) {
        heading.scrollIntoView();
        return;
      }
    }
  }
}

/** The sections the open editors take in the rendered page. */
class Open {
  private readonly taken: { part: MarkdownOpenPart; block: HTMLElement }[];

  constructor(parts: readonly MarkdownOpenPart[], blocks: ReadonlyMap<string, HTMLElement | null>) {
    this.taken = parts.flatMap((part) => {
      const block = blocks.get(part.key);
      return block ? [{ part, block }] : [];
    });
  }

  /** An editor stands in place of this section's content. */
  editing(block: Element): boolean {
    return this.taken.some((open) => open.part.place === 'in' && open.block === block);
  }

  /** A section being added follows this one. */
  adding(block: Element): boolean {
    return this.taken.some((open) => open.part.place === 'after' && open.block === block);
  }

  /** This section overlaps a section an editor takes: saving one would change the other. */
  blocks(block: Element): boolean {
    return this.taken.some((open) => overlaps(open.block, block));
  }
}
