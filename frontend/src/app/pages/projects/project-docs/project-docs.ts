// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiFocusTrap } from '@taiga-ui/cdk';
import {
  TUI_BREAKPOINT,
  TuiButton,
  TuiDropdown,
  TuiNotification,
  TuiPopup,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiBadge, TuiChevron, TuiDrawer, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiHeader } from '@taiga-ui/layout';
import { filter, map, startWith } from 'rxjs';
import { AssistantPanelState } from '../../../core/assistant/assistant-panel-state';
import { DocContainer } from '../../../core/docs/doc-container';
import { DrawioEditor } from './doc-page/doc-diagram-button/drawio-editor';
import { DocOutline } from './doc-outline/doc-outline';
import { DocOutlineStore } from './doc-outline-store';
import { DocReviewsStore } from './doc-reviews-store';
import { DocTreeActions } from './doc-tree-actions';
import { DocTreeStore } from './doc-tree-store';
import { DocTree } from './doc-tree/doc-tree';
import { PageHeader } from '../../../shared/page-header/page-header';

/** From this width the page's sections get a column of their own; below it, the header menu. */
const OUTLINE_DOCKED_QUERY = '(min-width: 90rem)';

/**
 * The docs of a project or of a documentation space (whichever {@link DocContainer} the route
 * provides): the page tree, the open page, then the page's sections
 * ("On this page"). Opening the space opens its first page. Below 1280 px the tree waits in a
 * drawer opened from the start; below 1440 px the sections are in a header menu.
 */
@Component({
  imports: [
    PageHeader,
    DocOutline,
    DocTree,
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDrawer,
    TuiDropdown,
    TuiFocusTrap,
    TuiHeader,
    TuiNotification,
    TuiPopup,
    TuiSkeleton,
    TuiTitle,
  ],
  providers: [DocTreeStore, DocReviewsStore, DocTreeActions, DocOutlineStore, DrawioEditor],
  selector: 'kn-project-docs',
  styleUrl: './project-docs.scss',
  templateUrl: './project-docs.html',
})
export class ProjectDocs {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly breakpoint = inject(TUI_BREAKPOINT);
  protected readonly container = inject(DocContainer);
  protected readonly store = inject(DocTreeStore);
  protected readonly outline = inject(DocOutlineStore);
  protected readonly actions = inject(DocTreeActions);
  protected readonly reviews = inject(DocReviewsStore);

  protected readonly placeholders = [1, 2, 3, 4];
  protected readonly canWrite = this.container.canWrite;
  protected readonly codeLinksActive = this.container.codeLinks;
  protected readonly archived = this.container.archived;
  private readonly assistant = inject(AssistantPanelState);
  /** Below 1280 px a docked tree leaves the page too narrow for diagrams and the comments. */
  // The docked assistant panel takes 30rem: under about 1600 px the tree folds as on a narrow window.
  private readonly compact = computed(
    () => this.breakpoint() !== 'desktopLarge' || this.assistant.crowded(),
  );
  protected readonly drawerOpen = signal(false);
  protected readonly outlineOpen = signal(false);

  private readonly child = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.firstChild?.snapshot ?? null),
    ),
    { initialValue: null },
  );
  private readonly atHome = computed(() => (this.child()?.routeConfig?.path ?? '') === '');
  private readonly atPage = computed(() => this.child()?.routeConfig?.path === ':pageId');
  protected readonly selectedId = computed(() => {
    const id = Number(this.child()?.paramMap.get('pageId') ?? null);
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  /**
   * On a phone or a tablet the tree is the home of the space; with a page or the review list open
   * it waits in the drawer.
   */
  protected readonly treeInDrawer = computed(() => this.compact() && !this.atHome());
  /** An empty space shows its home alone: the empty state there offers the first page. */
  protected readonly treeShown = computed(
    () => this.store.loading() || this.store.failed() || this.store.pages().length > 0,
  );
  protected readonly treeDocked = computed(() => !this.treeInDrawer() && this.treeShown());
  /** Between 1280 and 1440 px a third column would leave the text about 55 characters a line. */
  private readonly outlineRoom = this.mediaSignal(OUTLINE_DOCKED_QUERY);
  protected readonly hasOutline = computed(() => this.outline.entries().length > 0);
  /**
   * Kept for every open page, with or without sections, so the text does not jump between pages.
   * The history has no sections: it takes the whole width.
   */
  protected readonly outlineColumn = computed(
    () => this.outlineRoom() && !this.compact() && this.atPage() && !this.outline.editing(),
  );
  protected readonly outlineInMenu = computed(() => !this.outlineColumn() && this.hasOutline());

  constructor() {
    effect(() => {
      const id = this.selectedId();
      untracked(() => this.store.selectedId.set(id));
    });
    // Once per page opened, as soon as the tree is there: not again when the tree reloads (live
    // events, moves, deletes), so a page the reader folds stays folded.
    const loaded = computed(() => !this.store.loading() && this.store.pages().length > 0);
    let revealed: number | null = null;
    effect(() => {
      const id = this.selectedId();
      if (id === null || id === revealed || !loaded()) {
        return;
      }
      revealed = id;
      untracked(() => this.store.reveal(id));
    });
    effect(() => {
      if (!this.treeInDrawer()) {
        untracked(() => this.drawerOpen.set(false));
      }
    });
    effect(() => {
      if (!this.outlineInMenu()) {
        untracked(() => this.outlineOpen.set(false));
      }
    });
  }

  private mediaSignal(query: string) {
    const media = this.document.defaultView?.matchMedia(query);
    const matches = signal(media?.matches ?? false);
    if (media) {
      const listener = (event: MediaQueryListEvent) => matches.set(event.matches);
      media.addEventListener('change', listener);
      inject(DestroyRef).onDestroy(() => media.removeEventListener('change', listener));
    }
    return matches.asReadonly();
  }

  /** Closes the drawer and gives the focus back to the Pages button. */
  protected closeDrawer(): void {
    // The focus trap hands the focus back to the button only when nothing has it when it goes.
    (this.document.activeElement as HTMLElement | null)?.blur();
    this.drawerOpen.set(false);
  }

  protected onOpened(): void {
    this.drawerOpen.set(false);
  }
}
