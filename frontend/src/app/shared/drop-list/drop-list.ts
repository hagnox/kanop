// SPDX-License-Identifier: AGPL-3.0-only
import {
  CDK_DRAG_CONFIG,
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  DragDropConfig,
} from '@angular/cdk/drag-drop';
import {
  DestroyRef,
  Directive,
  contentChildren,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { filter, fromEvent, ignoreElements, map, merge, switchMap, tap } from 'rxjs';
import { DragSession } from '../../core/drag/drag-session';

/**
 * Drag options of every card of a `knDropList`. The preview is the CDK clone of the card (same
 * size and grab offset) inserted in the list itself, so it keeps the styles that depend on its
 * ancestors (display mode, board cell) and the theme; the CDK shows it in the top layer, so the
 * scrollers do not clip it.
 */
export const DRAG_CONFIG: DragDropConfig = {
  previewClass: 'kn-drag-preview',
  previewContainer: 'parent',
};

/**
 * Shared drag behaviour of a `cdkDropList`: the Kanop drag look, the source list highlighted while
 * its card is away, and `knDropped`, which replaces `cdkDropListDropped` and skips drags cancelled
 * with Escape or released outside every list (the CDK then returns the card to its place; a
 * release outside is announced, so a drop on a row header or a gap is never lost silently).
 */
@Directive({
  selector: '[cdkDropList][knDropList]',
  providers: [{ provide: CDK_DRAG_CONFIG, useValue: DRAG_CONFIG }],
  host: { '[class.kn-drop-source]': 'source()' },
})
export class DropList<T = unknown> {
  private readonly list = inject<CdkDropList<T>>(CdkDropList, { self: true });
  private readonly session = inject(DragSession);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly items = contentChildren(CdkDrag, { descendants: true });

  /** The list data, passed to `cdkDropListData` (typed here so `knDropped` is typed too). */
  readonly data = input<T>(undefined, { alias: 'knDropListData' });
  readonly knDropped = output<CdkDragDrop<T, T>>();
  protected readonly source = signal(false);

  constructor() {
    effect(() => {
      // Lists without data (rank-only lists) never read it.
      this.list.data = this.data() as T;
    });
    this.list.dropped.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (this.session.accepts(event)) {
        this.knDropped.emit(event);
      } else if (!this.session.escaped) {
        this.notifications
          .open(this.transloco.translate('common.dropCancelled'), { appearance: 'warning' })
          .subscribe();
      }
    });
    toObservable(this.items)
      .pipe(
        switchMap((items) =>
          merge(
            ...items.map((item) =>
              merge(
                item.started.pipe(
                  map(() => {
                    matchPreviewHeight(item);
                    return item.element.nativeElement as HTMLElement | null;
                  }),
                ),
                item.ended.pipe(map(() => null)),
                merge(
                  fromEvent<MouseEvent>(item.getRootElement(), 'mousedown'),
                  fromEvent<TouchEvent>(item.getRootElement(), 'touchstart', { passive: true }),
                ).pipe(
                  filter(() => !item.disabled),
                  tap((event) => this.session.grabbed(item.getRootElement(), event)),
                  ignoreElements(),
                ),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((source) => this.setDragging(source));
    inject(DestroyRef).onDestroy(() => {
      if (this.source()) {
        this.session.stop();
      }
    });
  }

  private setDragging(source: HTMLElement | null): void {
    this.source.set(source !== null);
    if (source) {
      this.session.start(source);
    } else {
      this.session.stop();
    }
  }
}

/**
 * The slot left by the card is a clone that does not always grow like the card did (a card taller
 * than its minimum height left a shorter slot), so it takes the height of the preview, which the
 * CDK sizes from the card.
 */
function matchPreviewHeight(item: CdkDrag): void {
  const preview = item.getRootElement().ownerDocument.querySelector('.kn-drag-preview');
  const height = preview?.getBoundingClientRect().height ?? 0;
  if (height > 0) {
    item.getPlaceholderElement().style.minBlockSize = `${height}px`;
  }
}
