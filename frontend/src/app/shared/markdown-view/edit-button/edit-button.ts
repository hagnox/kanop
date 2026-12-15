// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, output } from '@angular/core';
import { TuiButton, TuiHint } from '@taiga-ui/core';

/**
 * The pencil next to a part of a rendered page (a section heading, a diagram) that opens the editor
 * on that part only. Mounted by `kn-markdown-view` into the rendered HTML, so it cannot be bound in
 * a template.
 */
@Component({
  imports: [TuiButton, TuiHint],
  selector: 'kn-markdown-edit-button',
  styleUrl: './edit-button.scss',
  templateUrl: './edit-button.html',
})
export class MarkdownEditButton {
  /** Names the part it edits: its accessible name and its hint. */
  readonly label = input.required<string>();
  readonly testId = input.required<string>();
  /** A visible label instead of the icon alone, for a part that has no heading next to it. */
  readonly text = input<string | null>(null);
  /** A shorter hint than the label, when the label repeats text already next to the button. */
  readonly hint = input<string | null>(null);
  readonly icon = input('@tui.square-pen');
  readonly size = input<'xs' | 's'>('s');
  /**
   * Why the part cannot be edited now (it overlaps an open editor). The button looks disabled but
   * stays focusable, so that its hint can tell why, on hover and from the keyboard.
   */
  readonly blocked = input<string | null>(null);
  readonly edit = output<void>();

  protected press(): void {
    if (!this.blocked()) {
      this.edit.emit();
    }
  }
}
