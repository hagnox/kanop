// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiHint } from '@taiga-ui/core';
import { DetailsDrawer, DetailsDrawerPanel } from '../details-drawer/details-drawer';

/** Legacy details panel header: previous / next, focus mode and close, above the projected body. */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiHint],
  selector: 'kn-details-panel',
  templateUrl: './details-panel.html',
  styleUrl: './details-panel.scss',
  host: {
    tabindex: '-1',
    '(keydown)': 'onKeydown($event)',
  },
})
export class DetailsPanel implements DetailsDrawerPanel {
  /** Prefix of the header buttons' test ids, so each panel keeps its own ids. */
  readonly testId = input('kn-details-panel');
  readonly hasPrevious = input(false);
  readonly hasNext = input(false);
  /** Names what the close button closes; the generic label when null. */
  readonly closeLabel = input<string | null>(null);
  readonly focus = model(false);
  readonly previous = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();

  constructor() {
    const unregister = inject(DetailsDrawer, { optional: true })?.register(this);
    if (unregister) {
      inject(DestroyRef).onDestroy(unregister);
    }
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // The panel is not modal: focus moves into it on open so keyboard users land on the details.
    afterNextRender(() => {
      if (!host.contains(host.ownerDocument.activeElement)) {
        host.focus({ preventScroll: true });
      }
    });
  }

  requestClose(): void {
    this.closed.emit();
  }

  // Arrow keys navigate only when the user is not typing or using a widget that owns them.
  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable], [role="tablist"]')) {
      return;
    }
    if (event.key === 'ArrowLeft' && this.hasPrevious()) {
      event.preventDefault();
      this.previous.emit();
    } else if (event.key === 'ArrowRight' && this.hasNext()) {
      event.preventDefault();
      this.next.emit();
    }
  }
}
