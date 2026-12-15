// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { WindowBar } from '../window-bar/window-bar';

/**
 * Toolbar row under the page header (search, member filter, grouping, page controls). It is the
 * page's window bar: it sticks under the top bar and publishes its height like any `.kn-window-bar`.
 * Put `.kn-window-actions` around what belongs on the right.
 */
@Component({
  selector: 'kn-page-toolbar',
  hostDirectives: [WindowBar],
  host: { class: 'kn-window-bar' },
  template: '<ng-content />',
  styleUrl: './page-toolbar.scss',
})
export class PageToolbar {}
