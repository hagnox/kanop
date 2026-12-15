// SPDX-License-Identifier: AGPL-3.0-only
import { ApplicationRef, EmbeddedViewRef, TemplateRef } from '@angular/core';
import { HEADING_ID_PREFIX, SECTION_HEADING_CLASS } from './markdown-render';
import { INTRO_BLOCK_CLASS, SECTION_BLOCK_CLASS } from './section-outline';

/** An editor shown inside the rendered page, at the place of the part it edits or adds. */
export interface MarkdownOpenPart {
  readonly key: string;
  /**
   * `in`: in place of the section's content; `after`: right after the section (a section being
   * added); `end`: after the whole page.
   */
  readonly place: 'in' | 'after' | 'end';
  /** The heading's anchor (its id without the prefix); empty for the intro and the end. */
  readonly anchor: string;
  readonly intro: boolean;
}

export interface MarkdownPartContext {
  readonly $implicit: string;
}

/** A section block whose content an editor replaces: its other children are hidden. */
export const OPEN_BLOCK_CLASS = 'kn-md-section-block_open';
export const PART_CLASS = 'kn-md-part';

/**
 * The elements of the page itself, not those of the editors it holds: an editor's preview renders
 * Markdown too, with its own headings, sections and diagrams.
 */
export function pageElements<T extends Element = HTMLElement>(
  root: Element,
  selector: string,
): T[] {
  // Only an editor inside this root counts: the root itself may be an editor's preview.
  return [...root.querySelectorAll<T>(selector)].filter((element) => {
    const part = element.closest(`.${PART_CLASS}`);
    return !part || !root.contains(part);
  });
}

/** The section block of a part, null for the end of the page or a section no longer there. */
export function partBlock(root: Element, part: MarkdownOpenPart): HTMLElement | null {
  if (part.place === 'end') {
    return null;
  }
  if (part.intro) {
    return pageElements(root, `.${INTRO_BLOCK_CLASS}`)[0] ?? null;
  }
  const id = HEADING_ID_PREFIX + part.anchor;
  const heading = pageElements(root, `.${SECTION_HEADING_CLASS}`).find(
    (candidate) => candidate.id === id,
  );
  const block = heading?.parentElement;
  return block?.classList.contains(SECTION_BLOCK_CLASS) ? block : null;
}

/** Two sections overlap when they are the same or one holds the other. */
export function overlaps(a: Element, b: Element): boolean {
  return a === b || a.contains(b) || b.contains(a);
}

/**
 * The editors of the open parts, created once from the caller's template and moved into the page
 * at each render. The page's HTML is replaced on each render, which takes them out of the document
 * without destroying them: the text typed and the caret stay, and the focus is given back.
 */
export class InlineParts {
  private readonly views = new Map<string, EmbeddedViewRef<MarkdownPartContext>>();
  /** The element of an editor that had the focus: a render takes it out of the document. */
  private focused: { key: string; element: HTMLElement } | null = null;

  constructor(
    private readonly appRef: ApplicationRef,
    private readonly document: Document,
  ) {}

  /** Creates the editors of the parts just opened and destroys those of the parts closed. */
  sync(parts: readonly MarkdownOpenPart[], template: TemplateRef<MarkdownPartContext> | null) {
    const keys = new Set(template ? parts.map((part) => part.key) : []);
    for (const [key, view] of this.views) {
      if (!keys.has(key)) {
        this.destroyView(key, view);
      }
    }
    for (const key of keys) {
      if (!this.views.has(key)) {
        const view = template!.createEmbeddedView({ $implicit: key });
        this.appRef.attachView(view);
        view.detectChanges();
        this.views.set(key, view);
      }
    }
  }

  /**
   * Puts each editor at its place in the rendered page `root` (the `.kn-md` element): in its section
   * block, after it, or after the page when its section is gone or it adds at the end. Returns the
   * section blocks the editors take, by key (null at the end of the page).
   */
  place(root: HTMLElement, parts: readonly MarkdownOpenPart[]): Map<string, HTMLElement | null> {
    const blocks = new Map<string, HTMLElement | null>();
    let end: ChildNode = root;
    for (const part of parts) {
      const nodes = this.nodes(part.key);
      if (nodes.length === 0) {
        continue;
      }
      const block = partBlock(root, part);
      blocks.set(part.key, block);
      if (block && part.place === 'in') {
        block.classList.add(OPEN_BLOCK_CLASS);
        block.append(...nodes);
      } else if (block) {
        block.after(...nodes);
      } else {
        end.after(...nodes);
        end = nodes[nodes.length - 1];
      }
    }
    this.restoreFocus();
    return blocks;
  }

  /** Takes the editors out of the page before it is unwrapped, so that no section holds them. */
  detach(): void {
    const active = this.document.activeElement;
    for (const [key, view] of this.views) {
      for (const node of view.rootNodes as ChildNode[]) {
        if (active instanceof HTMLElement && node.contains(active)) {
          this.focused = { key, element: active };
        }
        node.remove();
      }
    }
  }

  /** The focus moved to `target`, inside the page or out of it. */
  track(target: EventTarget | null): void {
    const key = this.keyOf(target);
    this.focused = key && target instanceof HTMLElement ? { key, element: target } : null;
  }

  /** A press elsewhere than in the focused editor: its focus is not given back after a render. */
  release(target: EventTarget | null): void {
    if (this.focused && this.keyOf(target) !== this.focused.key) {
      this.focused = null;
    }
  }

  destroy(): void {
    for (const [key, view] of this.views) {
      this.destroyView(key, view);
    }
  }

  private restoreFocus(): void {
    const focused = this.focused;
    const active = this.document.activeElement;
    if (!focused || (active && active !== this.document.body) || !focused.element.isConnected) {
      return;
    }
    // A text field keeps its selection while out of the document: the caret comes back with it.
    focused.element.focus({ preventScroll: true });
  }

  private keyOf(target: EventTarget | null): string | null {
    if (!(target instanceof Node)) {
      return null;
    }
    for (const [key, view] of this.views) {
      if ((view.rootNodes as Node[]).some((node) => node.contains(target))) {
        return key;
      }
    }
    return null;
  }

  private nodes(key: string): ChildNode[] {
    const nodes = (this.views.get(key)?.rootNodes ?? []) as ChildNode[];
    for (const node of nodes) {
      if (node instanceof HTMLElement) {
        node.classList.add(PART_CLASS);
      }
    }
    return nodes;
  }

  private destroyView(key: string, view: EmbeddedViewRef<MarkdownPartContext>): void {
    (view.rootNodes as ChildNode[]).forEach((node) => node.remove());
    view.destroy();
    this.views.delete(key);
    if (this.focused?.key === key) {
      this.focused = null;
    }
  }
}
