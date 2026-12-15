// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { HEADING_ID_PREFIX } from '../../../shared/markdown-view/markdown-render';
import { MarkdownHeading } from '../../../shared/markdown-view/markdown-view';

/** A section of the open page, as "On this page" lists it. */
export interface OutlineEntry {
  /** The heading's element id. */
  readonly id: string;
  /** The URL fragment: the id without its prefix, as the sections endpoint names it. */
  readonly anchor: string;
  readonly text: string;
  readonly level: number;
}

/** Below this many sections a page is short enough to read without an outline. */
export const OUTLINE_MIN_ENTRIES = 2;
const OUTLINE_LEVELS: ReadonlySet<number> = new Set([2, 3]);
/** How long a section reached from the URL is kept in place while diagrams and images load. */
const SETTLE_MS = 3000;

export function outlineEntries(headings: readonly MarkdownHeading[]): OutlineEntry[] {
  return headings
    .filter((heading) => OUTLINE_LEVELS.has(heading.level) && heading.text)
    .map((heading) => ({
      id: heading.id,
      anchor: heading.id.slice(HEADING_ID_PREFIX.length),
      text: heading.text,
      level: heading.level,
    }));
}

/**
 * The sections of the page open in the docs space, which one is being read, and the URL fragment
 * to reach. The page fills it, the layout shows it: beside the page on wide screens, in a header
 * menu below 1280 px. Provided by the docs layout.
 */
@Injectable()
export class DocOutlineStore {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);

  private readonly sections = signal<readonly OutlineEntry[]>([]);
  /** The page the sections belong to. */
  readonly pageId = signal<number | null>(null);
  readonly entries = computed(() =>
    this.sections().length >= OUTLINE_MIN_ENTRIES ? this.sections() : [],
  );
  /** Id of the section being read. */
  readonly active = signal<string | null>(null);
  /** The open page is being edited: the editor takes the whole width. */
  readonly editing = signal(false);

  /** The URL's fragment and the page it names, until that page shows the heading. */
  private pending: { pageId: number; fragment: string; focus?: boolean } | null = this.target();
  /** A section just picked keeps the highlight while the page has not moved since. */
  private picked: { id: string; y: number } | null = null;
  private stopSettling: (() => void) | null = null;

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.pending = this.target();
        this.reveal();
      });
    inject(DestroyRef).onDestroy(() => this.stopSettling?.());
    effect((onCleanup) => {
      if (this.entries().length === 0) {
        this.active.set(null);
        return;
      }
      const view = this.document.defaultView;
      if (!view) {
        return;
      }
      let frame = 0;
      const schedule = () => {
        if (!frame) {
          frame = view.requestAnimationFrame(() => {
            frame = 0;
            this.track();
          });
        }
      };
      view.addEventListener('scroll', schedule, { passive: true });
      view.addEventListener('resize', schedule, { passive: true });
      this.track();
      onCleanup(() => {
        view.removeEventListener('scroll', schedule);
        view.removeEventListener('resize', schedule);
        view.cancelAnimationFrame(frame);
      });
    });
  }

  /** The headings of the page now shown; called after each render of its body. */
  show(pageId: number, headings: readonly MarkdownHeading[]): void {
    this.pageId.set(pageId);
    this.sections.set(outlineEntries(headings));
    this.reveal();
    this.track();
  }

  /** The page left, or it is being edited: no outline. */
  clear(pageId: number | null): void {
    if (pageId !== null && pageId !== this.pageId()) {
      return;
    }
    this.sections.set([]);
    this.pageId.set(null);
    this.picked = null;
    this.stopSettling?.();
  }

  /** Scrolls to a section picked in the outline; its link puts the fragment in the URL. */
  go(entry: OutlineEntry): void {
    const heading = this.document.getElementById(entry.id);
    if (!heading) {
      return;
    }
    this.stopSettling?.();
    heading.scrollIntoView();
    this.picked = { id: entry.id, y: this.document.defaultView?.scrollY ?? 0 };
    this.active.set(entry.id);
    // Reading goes on from the section, not from the link (or the menu button, far above by now).
    // After the frame in which a menu closes and gives the focus back to its button.
    heading.tabIndex = -1;
    this.document.defaultView?.requestAnimationFrame(() => heading.focus({ preventScroll: true }));
  }

  /**
   * Brings a section into view, and the focus to its heading, once its page is shown again: back
   * from editing that section, reading goes on where it was.
   */
  reach(pageId: number, anchor: string): void {
    this.pending = { pageId, fragment: anchor, focus: true };
    this.reveal();
  }

  private target(): { pageId: number; fragment: string } | null {
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let pageId: number | null = null;
    while (route) {
      pageId = Number(route.paramMap.get('pageId')) || pageId;
      route = route.firstChild;
    }
    const fragment = this.router.parseUrl(this.router.url).fragment;
    return pageId && fragment ? { pageId, fragment } : null;
  }

  private reveal(): void {
    // The page view is reused from page to page: until it shows the page the URL names, the
    // headings on screen are the previous page's.
    if (!this.pending || this.pending.pageId !== this.pageId()) {
      return;
    }
    const fragment = this.pending.fragment;
    let name: string;
    try {
      name = decodeURIComponent(fragment);
    } catch {
      this.pending = null;
      return;
    }
    const heading = this.document.getElementById(HEADING_ID_PREFIX + name);
    if (!heading) {
      return;
    }
    const focus = this.pending.focus;
    this.pending = null;
    heading.scrollIntoView();
    if (focus) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    this.settle(heading);
  }

  /**
   * Diagrams and images above the section load after it was reached and push it down: it is
   * brought back into view until the reader scrolls on their own.
   */
  private settle(heading: HTMLElement): void {
    this.stopSettling?.();
    const view = this.document.defaultView;
    const body = this.document.body;
    if (!view || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => heading.scrollIntoView());
    observer.observe(body);
    const inputs = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    const stop = () => {
      observer.disconnect();
      view.clearTimeout(timer);
      inputs.forEach((type) => view.removeEventListener(type, stop, true));
      if (this.stopSettling === stop) {
        this.stopSettling = null;
      }
    };
    const timer = view.setTimeout(stop, SETTLE_MS);
    inputs.forEach((type) => view.addEventListener(type, stop, { capture: true, passive: true }));
    this.stopSettling = stop;
  }

  /** The section being read: the last heading near the top, the last one at the page end. */
  private track(): void {
    const entries = this.entries();
    const view = this.document.defaultView;
    if (entries.length === 0 || !view) {
      return;
    }
    if (this.picked) {
      if (Math.abs(view.scrollY - this.picked.y) < 2) {
        return;
      }
      this.picked = null;
    }
    const root = this.document.documentElement;
    // A heading counts as reached in the top third of the window, at least below the top bar.
    const padding = parseFloat(view.getComputedStyle(root).scrollPaddingTop) || 0;
    const limit = Math.max(padding + 8, view.innerHeight * 0.3);
    // The last sections may be too short to ever reach the top: at the end of a scrolled page, the
    // last one is being read.
    const atEnd = view.scrollY > 0 && view.innerHeight + view.scrollY >= root.scrollHeight - 2;
    let active = entries[0].id;
    for (const entry of entries) {
      const heading = this.document.getElementById(entry.id);
      if (heading && (atEnd || heading.getBoundingClientRect().top <= limit)) {
        active = entry.id;
      }
    }
    this.active.set(active);
  }
}
