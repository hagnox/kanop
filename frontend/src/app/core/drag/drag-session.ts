// SPDX-License-Identifier: AGPL-3.0-only
import { DragDropRegistry } from '@angular/cdk/drag-drop';
import { DOCUMENT } from '@angular/common';
import { Service, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { pinned } from '../layout/pinned';

/** Root (`html`) classes of a running drag, styled once in `styles.scss`. */
export const DRAG_CLASSES = {
  dragging: 'kn-dragging',
  outside: 'kn-drag-outside',
  cancelled: 'kn-drag-cancelled',
} as const;

export const SETTLING_CLASS = 'kn-drag-settling';
/** Blank layer shown over the page while the pointer is outside every list (styles.scss). */
export const BLOCKER_CLASS = 'kn-drag-blocker';
// The app header and the window bar that sticks under it.
const TOP_BARS = '[tuiNavigationHeader], .kn-window-bar';
const PLACEHOLDER_GAP = 8;
// Band under the stuck bars where a drag scrolls the page up, slowly: a board's column titles sit
// there, and a card carried across them to another column sent the page to the top. The step (px
// per frame) grows to the band step at its top, then to the fastest step over the bars.
const EDGE_SCROLL_BAND = 48;
const EDGE_SCROLL_BAND_STEP = 4;
const EDGE_SCROLL_STEP = 16;
// How far up a card grabbed in the band must be carried before the band scrolls.
const EDGE_SCROLL_ARM = 8;
// The CDK's default drag start threshold, measured like it (x + y): a shorter move is a click.
const DRAG_START_THRESHOLD = 5;
const ACCEPTING_LISTS = '.cdk-drop-list-receiving, .cdk-drop-list-dragging, .kn-drop-source';
// Window capture runs before the CDK's document listeners.
const POINTER_LISTENER = { capture: true, passive: true } as const;

/**
 * The drag in progress on the page: body classes for the shared look, Escape to cancel, and
 * whether a drop must be applied. The CDK has no cancel, so Escape ends the drag like a release
 * and the drop is then refused.
 */
@Service()
export class DragSession {
  private readonly document = inject(DOCUMENT);
  // The root, not the body: a short page leaves `html` below the body, where the cursor would
  // fall back to the arrow during a drag.
  private readonly root = this.document.documentElement;
  private readonly registry = inject(DragDropRegistry);
  private cancelled = false;
  private moves: Subscription | null = null;
  private readonly running = signal(false);
  /** Whether a drag runs, for layouts that differ during a drag. */
  readonly active = this.running.asReadonly();
  private blocker: HTMLElement | null = null;
  private lists: readonly Element[] = [];
  private rects: readonly DOMRect[] | null = null;
  private frame = 0;
  private scrollFrame = 0;
  private pointerY: number | null = null;
  // Taken at the drag start: near the top of the page the bars unstick and slide down under a
  // pointer that has not moved, which turned the band into the fast zone by itself.
  private barsBottom = 0;
  private startScrollY = 0;
  // A card grabbed in the band scrolled the page as soon as the drag started, the pointer still:
  // the band waits until the pointer has left it or been carried up from where it grabbed.
  private grabY: number | null = null;
  private edgeScrollArmed = false;
  private releaseGrab: (() => void) | null = null;

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      // Captured first so the details panel or a dialog does not also close on this Escape.
      event.preventDefault();
      event.stopImmediatePropagation();
      this.cancel();
    }
  };

  /**
   * A card was pressed. Its button takes the focus on mousedown, and when the CDK then moved the
   * focused card out of its list to start the drag, the browser scrolled the page (by up to a card,
   * at the end of the page). The focus leaves the card on the move that starts the drag, before
   * the CDK's own listeners see it; a click, even with a pixel of jitter, keeps it.
   */
  grabbed(source: HTMLElement, event: MouseEvent | TouchEvent): void {
    this.releaseGrab?.();
    const view = this.document.defaultView;
    const start = pointOf(event);
    if (!view || !start) {
      return;
    }
    const onMove = (move: MouseEvent | TouchEvent): void => {
      const point = pointOf(move);
      if (
        !point ||
        Math.abs(point.clientX - start.clientX) + Math.abs(point.clientY - start.clientY) <
          DRAG_START_THRESHOLD
      ) {
        return;
      }
      release();
      const active = this.document.activeElement;
      if (active instanceof HTMLElement && source.contains(active)) {
        active.blur();
      }
    };
    const release = (): void => {
      this.releaseGrab = null;
      for (const type of ['mousemove', 'touchmove'] as const) {
        view.removeEventListener(type, onMove, POINTER_LISTENER);
      }
      for (const type of ['mouseup', 'touchend', 'touchcancel'] as const) {
        view.removeEventListener(type, release, true);
      }
    };
    this.releaseGrab = release;
    for (const type of ['mousemove', 'touchmove'] as const) {
      view.addEventListener(type, onMove, POINTER_LISTENER);
    }
    for (const type of ['mouseup', 'touchend', 'touchcancel'] as const) {
      view.addEventListener(type, release, true);
    }
  }

  /**
   * `source` is the grabbed card: the CDK hides it, so it never gets its `mouseleave` and its
   * hints would stay open anchored to nothing. Leaving it by hand closes them (Taiga hints are
   * driven by `mouseleave`); `tui-hint` is hidden by CSS while the page is `kn-dragging`.
   */
  start(source?: HTMLElement): void {
    this.stop();
    this.document.defaultView?.removeEventListener('pointermove', this.onSettled, true);
    this.root.classList.remove(SETTLING_CLASS);
    this.cancelled = false;
    this.barsBottom = this.coveredBottom();
    this.startScrollY = this.document.defaultView?.scrollY ?? 0;
    this.root.classList.add(DRAG_CLASSES.dragging);
    const view = this.document.defaultView;
    view?.addEventListener('keydown', this.onKeydown, true);
    view?.addEventListener('mousemove', this.onPointerMove, POINTER_LISTENER);
    view?.addEventListener('touchmove', this.onPointerMove, POINTER_LISTENER);
    this.moves = this.registry.pointerMove.subscribe((event) => this.revealPlaceholder(event));
    this.blocker = this.document.createElement('div');
    this.blocker.className = BLOCKER_CLASS;
    this.blocker.setAttribute('aria-hidden', 'true');
    this.document.body.append(this.blocker);
    this.running.set(true);
    source?.querySelectorAll('*').forEach((element) => leave(element));
    if (source) {
      leave(source);
    }
  }

  stop(): void {
    this.moves?.unsubscribe();
    this.moves = null;
    const view = this.document.defaultView;
    view?.cancelAnimationFrame(this.frame);
    this.frame = 0;
    view?.cancelAnimationFrame(this.scrollFrame);
    this.scrollFrame = 0;
    this.pointerY = null;
    this.grabY = null;
    this.edgeScrollArmed = false;
    this.blocker?.remove();
    this.blocker = null;
    this.lists = [];
    this.rects = null;
    view?.removeEventListener('keydown', this.onKeydown, true);
    view?.removeEventListener('mousemove', this.onPointerMove, POINTER_LISTENER);
    view?.removeEventListener('touchmove', this.onPointerMove, POINTER_LISTENER);
    this.running.set(false);
    const wasDragging = this.root.classList.contains(DRAG_CLASSES.dragging);
    this.root.classList.remove(...Object.values(DRAG_CLASSES));
    if (wasDragging) {
      this.settle();
    }
  }

  /**
   * After a drop the pointer rests on the moved card, whose hint opens (after Taiga's show delay)
   * anchored to the card's old place and stays there. Hints stay hidden until the pointer really
   * moves; then every hint opened meanwhile is closed by leaving its host, and only a new hover
   * opens one at the right place.
   */
  private settle(): void {
    this.root.classList.add(SETTLING_CLASS);
    const view = this.document.defaultView;
    view?.removeEventListener('pointermove', this.onSettled, true);
    view?.addEventListener('pointermove', this.onSettled, { capture: true, once: true });
  }

  private readonly onSettled = (): void => {
    this.document.querySelectorAll('.cdk-drop-list *').forEach((element) => leave(element));
    this.root.classList.remove(SETTLING_CLASS);
  };

  /**
   * A drop is applied only when the drag was not cancelled and ended over the list it landed in.
   * The pointer is compared with the list's live rectangle, not the CDK's `isPointerOverContainer`:
   * that one uses a rectangle cached when the card entered the list, which is off by the distance
   * the planning board auto-scrolled since (a release in the part of a sprint that had moved away
   * from the cached position was refused although the slot showed it valid).
   */
  accepts(event: DropEnd): boolean {
    return !this.cancelled && pointerOverList(event);
  }

  /** The drag ended with Escape: the user chose to cancel, nothing to announce. */
  get escaped(): boolean {
    return this.cancelled;
  }

  private cancel(): void {
    this.cancelled = true;
    this.root.classList.add(DRAG_CLASSES.cancelled);
    this.registry.pointerUp.next(new MouseEvent('mouseup'));
  }

  // The CDK keeps the card in the last list it entered; flag when the pointer is over none of the
  // lists that accept it so the target highlight and the slot go away (the drop is refused there).
  // The lists come from classes set at the drag start, not from `.cdk-drop-list-dragging`, which
  // the CDK only moves on its next change detection and would still name the previous list after a
  // quick move.
  // The flag must change before the CDK handles the same move, which hit-tests the page right
  // after: with the slot still hidden by the flag, its sort saw the note under the pointer and put
  // the slot after it (a story dropped on the top of another landed below it), and with the
  // blocker layer still shown it would not see the list at all.
  private readonly onPointerMove = (event: MouseEvent | TouchEvent): void => {
    const point = pointOf(event);
    const rects = this.acceptingRects();
    const inside =
      rects.length === 0 ||
      (!!point &&
        rects.some(
          (rect) =>
            point.clientX >= rect.left &&
            point.clientX <= rect.right &&
            point.clientY >= rect.top &&
            point.clientY <= rect.bottom,
        ));
    this.root.classList.toggle(DRAG_CLASSES.outside, !inside);
    this.pointerY = point?.clientY ?? null;
    this.grabY ??= this.pointerY;
    if (!this.scrollFrame) {
      this.scrollUnderBars();
    }
  };

  // The CDK scrolls the window only when the pointer nears the window's top edge, which the sticky
  // header and window bar cover: dragging a card up to the bar did not scroll. The page scrolls up
  // while the pointer is over the bars or just under them, faster the higher it is.
  private readonly scrollUnderBars = (): void => {
    this.scrollFrame = 0;
    const view = this.document.defaultView;
    if (!view || this.pointerY === null || view.scrollY <= 0) {
      return;
    }
    const depth = this.barsBottom + EDGE_SCROLL_BAND - this.pointerY;
    if (depth <= 0 || (this.grabY !== null && this.pointerY <= this.grabY - EDGE_SCROLL_ARM)) {
      this.edgeScrollArmed = true;
    }
    if (depth <= 0 || !this.edgeScrollArmed) {
      return;
    }
    view.scrollBy(0, -Math.ceil(edgeScrollStep(depth)));
    this.scrollFrame = view.requestAnimationFrame(this.scrollUnderBars);
  };

  // The flag cannot wait for a frame (see above), so the reads are what gets throttled: the lists
  // are looked up once their classes are rendered (one change detection after the start, all in
  // the same pass, and fixed for the drag), their rectangles at most once per animation frame
  // (scrolling and the slot move them).
  private acceptingRects(): readonly DOMRect[] {
    if (this.rects) {
      return this.rects;
    }
    if (this.lists.length === 0) {
      this.lists = Array.from(this.document.querySelectorAll(ACCEPTING_LISTS));
    }
    this.rects = this.lists.map((list) => list.getBoundingClientRect());
    this.frame =
      this.document.defaultView?.requestAnimationFrame(() => {
        this.rects = null;
        this.frame = 0;
      }) ?? 0;
    return this.rects;
  }

  // The CDK scrolls the window when the pointer nears its top edge, which is where the sticky app
  // header and window bar sit: the slot would end up under them. The page is scrolled back by the
  // overlap. Not while the pointer is in the band under the bars: carried across a board's column
  // titles, the card put the slot first in a column scrolled under the bars, and revealing it
  // jumped the page up by the whole scroll; the band scrolls slowly there instead. Nor before the
  // page has scrolled up: a card grabbed half under the bars put its slot there, and revealing it
  // moved the page as the drag started.
  private revealPlaceholder(event: MouseEvent | TouchEvent): void {
    const view = this.document.defaultView;
    const placeholder = this.document.querySelector('.cdk-drag-placeholder');
    if (!view || !placeholder || view.scrollY <= 0 || view.scrollY >= this.startScrollY) {
      return;
    }
    const pointerY = clientY(event);
    if (
      pointerY !== null &&
      pointerY > this.barsBottom &&
      pointerY <= this.barsBottom + EDGE_SCROLL_BAND
    ) {
      return;
    }
    const overlap = this.coveredBottom() - placeholder.getBoundingClientRect().top;
    if (overlap > 0) {
      view.scrollBy(0, -(overlap + PLACEHOLDER_GAP));
    }
  }

  /** Bottom of the sticky bars at the top of the window, 0 without any (a static bar scrolls away). */
  private coveredBottom(): number {
    const bars = Array.from(this.document.querySelectorAll(TOP_BARS)).filter(pinned);
    return Math.max(0, ...bars.map((bar) => bar.getBoundingClientRect().bottom));
  }
}

/** What of a CDK drop event `accepts` reads: the list the card landed in and the release point. */
export interface DropEnd {
  readonly container: { readonly element: { readonly nativeElement: HTMLElement } };
  readonly dropPoint: { readonly x: number; readonly y: number };
}

function pointerOverList({ container, dropPoint }: DropEnd): boolean {
  const rect = container.element.nativeElement.getBoundingClientRect();
  return (
    dropPoint.x >= rect.left &&
    dropPoint.x <= rect.right &&
    dropPoint.y >= rect.top &&
    dropPoint.y <= rect.bottom
  );
}

function pointOf(event: MouseEvent | TouchEvent): { clientX: number; clientY: number } | undefined {
  return 'touches' in event ? (event.touches[0] ?? event.changedTouches[0]) : event;
}

function clientY(event: MouseEvent | TouchEvent): number | null {
  return pointOf(event)?.clientY ?? null;
}

function leave(element: Element): void {
  element.dispatchEvent(new MouseEvent('mouseleave'));
}

/** Scroll step for a pointer `depth` px into the band under the bars (beyond it: over them). */
function edgeScrollStep(depth: number): number {
  if (depth <= EDGE_SCROLL_BAND) {
    return (EDGE_SCROLL_BAND_STEP * depth) / EDGE_SCROLL_BAND;
  }
  const over = Math.min(depth - EDGE_SCROLL_BAND, EDGE_SCROLL_BAND) / EDGE_SCROLL_BAND;
  return EDGE_SCROLL_BAND_STEP + (EDGE_SCROLL_STEP - EDGE_SCROLL_BAND_STEP) * over;
}
