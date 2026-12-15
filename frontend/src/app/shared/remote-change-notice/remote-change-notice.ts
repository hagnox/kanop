// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiNotification, TuiTitle } from '@taiga-ui/core';
import { RemoteChange } from '../../core/events/live-item';
import { ClampHint } from '../clamp-hint/clamp-hint';

/**
 * Inline notice of a details panel whose item someone else changed while the form holds edits:
 * "Changed by Alice", with Reload to take their version. It blocks nothing; the panel's own save
 * keeps the user's edits (and removes the notice).
 */
@Component({
  imports: [ClampHint, TranslocoPipe, TuiButton, TuiNotification, TuiTitle],
  selector: 'kn-remote-change-notice',
  styleUrl: './remote-change-notice.scss',
  templateUrl: './remote-change-notice.html',
  host: { '[class.one-line]': 'oneLine()' },
})
export class RemoteChangeNotice {
  readonly change = input.required<RemoteChange>();
  /** Test id of the notice; the button gets `<testId>-reload`. */
  readonly testId = input('kn-remote-change');
  /**
   * Narrow, the notice keeps to one line: who changed it, and Reload. For a notice stuck over a
   * long text being typed on a phone, where three lines hid most of what is left of the screen.
   */
  readonly oneLine = input(false);
  readonly reload = output<void>();
}
