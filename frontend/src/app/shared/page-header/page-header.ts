// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  contentChild,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiItem } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiHintDescribe,
  TuiIcon,
  TuiLink,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiItemsWithMore } from '@taiga-ui/kit';
import { TuiHeader } from '@taiga-ui/layout';
import { ProjectContext } from '../../core/project/project-context';
import { PROJECT_TABS } from '../../core/project/project-tabs';
import { ClampHint } from '../clamp-hint/clamp-hint';
import { PageMenu } from './page-menu';

export interface PageCrumb {
  /** i18n key of the label. */
  key: string;
  link: string | readonly unknown[];
  testId: string;
}

type Crumb = Omit<PageCrumb, 'key'> & { label: string };

/**
 * Header shared by every page: breadcrumb, title (text and/or projected `[knPageTitle]` content, e.g. a
 * sprint switcher), subtitle, actions on the right (`[knPageActions]`), a "..." menu when the page
 * gives an `ng-template knPageMenu`, then the optional `kn-page-toolbar` row.
 *
 * Inside a project the breadcrumb is always Projects / project name / project window (the window of
 * the route, or `window`); `crumbs` adds the levels between the window and the title. The host has
 * no box (`display: contents`) so the toolbar sticks across the whole page, as the window bars did.
 */
@Component({
  imports: [
    ClampHint,
    NgTemplateOutlet,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiHintDescribe,
    TuiIcon,
    TuiHeader,
    TuiItem,
    TuiItemsWithMore,
    TuiLink,
    TuiTitle,
  ],
  selector: 'kn-page-header',
  templateUrl: './page-header.html',
  styleUrl: './page-header.scss',
})
export class PageHeader {
  private readonly context = inject(ProjectContext);
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private readonly routeWindow = windowOf(inject(ActivatedRoute, { optional: true }));

  /** Title text; leave it empty when the page projects `[knPageTitle]` content instead. */
  readonly heading = input('');
  readonly subtitle = input<string | null>(null);
  /** Number of items the page lists, shown after the title; none while loading. */
  readonly count = input<number | null>(null);
  /**
   * Project window (`PROJECT_TABS` id) shown as the last project level of the breadcrumb, for a page
   * outside its window's route (the retrospective under planning); by default the route's window.
   */
  readonly window = input<string | null>(null);
  readonly crumbs = input<readonly PageCrumb[]>([]);
  /** `data-testid` of the title. */
  readonly testId = input<string | null>(null);

  /**
   * Own "…" menu rather than Taiga's breadcrumbs: theirs is a listbox of options wrapping the links,
   * aligned to the end of the button and cut at the crumb width.
   */
  protected readonly crumbsOpen = signal(false);
  protected readonly menu = contentChild(PageMenu);
  protected readonly menuOpen = signal(false);
  private readonly menuButton = viewChild<ElementRef<HTMLElement>>('menuButton');

  protected readonly projectCrumbs = computed<Crumb[]>(() => {
    this.translation();
    const project = this.context.project();
    if (project === null) {
      return [];
    }
    const crumbs: Crumb[] = [
      { label: project.name, link: ['/projects', project.pkey], testId: 'kn-page-crumb-project' },
    ];
    const tab = this.window() ?? this.routeWindow;
    if (tab !== null) {
      crumbs.push({
        label: this.transloco.translate(`project.tabs.${tab}`),
        link: ['/projects', project.pkey, tab],
        testId: `kn-page-crumb-${tab}`,
      });
    }
    return crumbs;
  });
  protected readonly trail = computed<readonly Crumb[]>(() => {
    this.translation();
    return [
      ...this.projectCrumbs(),
      ...this.crumbs().map((crumb) => ({ ...crumb, label: this.transloco.translate(crumb.key) })),
    ];
  });

  /**
   * A click in the open menu closes it and puts focus on its button before the entry runs: the
   * entry goes away with the menu, and a dialog it opens remembers the focused element to give
   * focus back to it. Picked with the keyboard, the entry itself had focus when the dialog
   * opened, so the capture phase is needed to move focus first.
   */
  constructor() {
    const document = inject(DOCUMENT);
    const onClick = (event: MouseEvent) => {
      if (this.menuOpen() && (event.target as Element | null)?.closest?.('.kn-page-menu')) {
        this.menuOpen.set(false);
        this.menuButton()?.nativeElement.focus();
      }
    };
    document.addEventListener('click', onClick, true);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('click', onClick, true));
  }
}

/** `PROJECT_TABS` id of the page's route, `/projects/:id/<window>/...`; null outside a project window. */
function windowOf(route: ActivatedRoute | null): string | null {
  // Page specs give partial ActivatedRoute stubs, without the route tree.
  const levels = route?.snapshot?.pathFromRoot ?? [];
  const segments = levels.flatMap((level) => level.url?.map((segment) => segment.path) ?? []);
  const at = segments.indexOf('projects');
  const id = at < 0 ? undefined : segments[at + 2];
  return PROJECT_TABS.find((tab) => tab.id === id)?.id ?? null;
}
