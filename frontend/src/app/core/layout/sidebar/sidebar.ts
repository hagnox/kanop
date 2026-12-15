// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiNavigation } from '@taiga-ui/layout';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { SIDEBAR_SHORTCUT } from '../sidebar-state/sidebar-state';
import { APP_SECTION } from './app-section';

export interface SidebarEntry {
  /** Compared with the sidebar's `current` entry. */
  id: string;
  /** Transloco key. */
  label: string;
  icon: string;
  link: readonly (string | number)[];
  testId: string;
  /** Sub pages listed under the entry, indented. */
  children?: readonly SidebarEntry[];
}

export interface SidebarSection {
  id: string;
  /** Transloco key of the section title. */
  label: string;
  entries: readonly SidebarEntry[];
}

/**
 * Left navigation of an area of the application (a project, the profile and administration): a
 * header projected with `[knSidebarHeader]`, titled sections of entries, entries kept at the
 * bottom, then the fold button. Folds to an icon rail whose entries name themselves in a hint; in
 * the drawer used on narrow windows it is always unfolded and has a close button instead.
 */
@Component({
  imports: [AppTheme, NgTemplateOutlet, RouterLink, TranslocoPipe, TuiHint, TuiIcon, TuiNavigation],
  selector: 'kn-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
  host: {
    '[class.expanded]': 'expanded()',
    '[class.in-drawer]': 'drawer()',
  },
})
export class Sidebar {
  /** Test id of the aside; the section titles and the fold button derive theirs from it. */
  readonly testId = input.required<string>();
  /** Transloco key naming the navigation landmark. */
  readonly label = input.required<string>();
  readonly sections = input<readonly SidebarSection[]>([]);
  readonly bottom = input<readonly SidebarEntry[]>([]);
  /** Id of the entry of the page shown. */
  readonly current = input<string | null>(null);
  readonly expanded = input(true);
  /** Shown in the drawer of narrow windows: no fold button, a close button instead. */
  readonly drawer = input(false);
  /** The fold button (rail) or the close button (drawer). */
  readonly toggle = output<void>();

  protected readonly shortcut = SIDEBAR_SHORTCUT;
  protected readonly app = APP_SECTION;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    // Taiga scrolls the entries in its own box: on a short window the current entry could sit
    // below it, out of sight. The box and the list settle after the first render (labels, the
    // administration entries), so the entry is brought into view again when either is resized.
    const reveal = () =>
      host.querySelector('.entry.current')?.scrollIntoView?.({ block: 'nearest' });
    effect(() => {
      this.current();
      this.sections();
      this.bottom();
      afterNextRender(reveal, { injector });
    });
    afterNextRender(
      () => {
        if (typeof ResizeObserver === 'undefined') {
          return;
        }
        const observer = new ResizeObserver(() => reveal());
        host.querySelectorAll('.t-nav-scrollbar, .nav').forEach((box) => observer.observe(box));
        injector.get(DestroyRef).onDestroy(() => observer.disconnect());
      },
      { injector },
    );
  }
}
