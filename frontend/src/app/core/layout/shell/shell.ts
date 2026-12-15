// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus, TuiFocusTrap, tuiIsElementEditable } from '@taiga-ui/cdk';
import {
  TUI_BREAKPOINT,
  TuiButton,
  TuiCell,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiPopup,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiDrawer } from '@taiga-ui/kit';
import { TuiNavigation } from '@taiga-ui/layout';
import { filter } from 'rxjs';
import { userName } from '../../../model/user';
import { AssistantPanel } from '../../../shared/assistant-panel/assistant-panel';
import { AppLogo } from '../../../shared/app-logo/app-logo';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { HintWhileClosed } from '../../../shared/hint-while-closed/hint-while-closed';
import { PopupLabel } from '../../../shared/popup-label/popup-label';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';
import { GlobalSearch } from '../global-search/global-search';
import { NotificationsMenu } from '../notifications-menu/notifications-menu';
import { AccountSidebar } from '../account-sidebar/account-sidebar';
import { CreateMenu } from '../create-menu/create-menu';
import { ProjectSidebar } from '../project-sidebar/project-sidebar';
import { ProjectSwitcher } from '../project-switcher/project-switcher';
import { SIDEBAR_SHORTCUT, SidebarState } from '../sidebar-state/sidebar-state';
import { Sidebar } from '../sidebar/sidebar';
import { appEntryOf } from '../sidebar/app-section';
import { TeamSwitcher } from '../team-switcher/team-switcher';
import { ASSISTANT_SHORTCUT, AssistantPanelState } from '../../assistant/assistant-panel-state';
import { AssistantChat } from '../../assistant/assistant-chat';
import { Auth } from '../../auth/auth';
import { Branding } from '../../branding/branding';
import { isSettingsUrl } from '../../settings/settings-sections';
import { LastProject } from '../../project/last-project';
import { ProjectContext } from '../../project/project-context';
import { projectPageOf } from '../../project/project-switch';

const DRAWER_LABELS = {
  project: { drawer: 'project.navigation', open: 'project.sidebar.open' },
  account: { drawer: 'settings.navigation', open: 'settings.sidebar.open' },
  none: { drawer: 'shell.navigation.label', open: 'shell.navigation.open' },
} as const;

@Component({
  imports: [
    AccountSidebar,
    AppLogo,
    AssistantPanel,
    AppTheme,
    CreateMenu,
    GlobalSearch,
    HintWhileClosed,
    NotificationsMenu,
    PopupLabel,
    ProjectSidebar,
    ProjectSwitcher,
    Sidebar,
    RouterLink,
    RouterOutlet,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiCell,
    TuiDataList,
    TuiDrawer,
    TuiDropdown,
    TuiFocusTrap,
    TuiHint,
    TuiNavigation,
    TuiPopup,
    TuiTitle,
    TeamSwitcher,
    UserAvatar,
  ],
  selector: 'kn-shell',
  styleUrl: './shell.scss',
  templateUrl: './shell.html',
  host: { '(document:keydown)': 'onShortcut($event)' },
})
export class Shell {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly context = inject(ProjectContext);
  protected readonly sidebar = inject(SidebarState);
  private readonly document = inject(DOCUMENT);
  private readonly breakpoint = inject(TUI_BREAKPOINT);
  private readonly injector = inject(Injector);
  private readonly lastProject = inject(LastProject);

  protected readonly branding = inject(Branding);
  protected readonly me = this.auth.me;
  /** Source code of the running version, offered to every user (AGPL-3.0 section 13). */
  protected readonly sourceUrl = computed(() => this.auth.config()?.sourceUrl ?? null);
  protected readonly menuOpen = signal(false);
  private readonly userButton = viewChild.required<ElementRef<HTMLElement>>('userButton');
  private readonly main = viewChild.required('main', { read: ElementRef<HTMLElement> });
  protected readonly displayName = computed(() => {
    const user = this.me();
    return user ? userName(user) : '';
  });

  protected readonly inProject = computed(() => !!this.context.project() || this.context.loading());
  /** Outside a project the header leads back to the last one, as legacy keeps its project menu. */
  protected readonly backLink = computed(() => (this.inProject() ? null : this.lastProject.link()));
  protected readonly backName = computed(() => this.lastProject.project()?.name ?? '');

  private readonly url = signal(this.router.url);
  protected readonly spacesOpen = computed(() => /^\/spaces(\/|\?|#|$)/.test(this.url()));
  protected readonly portfoliosOpen = computed(() => /^\/portfolios(\/|\?|#|$)/.test(this.url()));
  /** Area whose sidebar is shown: the open project, the settings (teams included), or none. */
  protected readonly area = computed<'project' | 'account' | null>(() => {
    if (this.inProject()) {
      return 'project';
    }
    return isSettingsUrl(this.url()) ? 'account' : null;
  });

  protected readonly shortcut = SIDEBAR_SHORTCUT;
  protected readonly assistantShortcut = ASSISTANT_SHORTCUT;
  protected readonly assistant = inject(AssistantPanelState);
  private readonly assistantChat = inject(AssistantChat);
  /** The button shows once the assistant is turned on; an open panel stays to say why it stopped. */
  protected readonly assistantOffered = computed(
    () => this.assistantChat.status()?.enabled === true,
  );
  private readonly assistantButton = viewChild<ElementRef<HTMLElement>>('assistantButton');
  /**
   * Below 768 px the sidebar is a drawer over the page, opened from the menu button. It also holds
   * the projects, teams and spaces of the top bar, so it exists on every page.
   */
  protected readonly drawerMode = computed(() => this.breakpoint() === 'mobile');
  protected readonly appEntry = computed(() => appEntryOf(this.url()));
  /** Names of the drawer and of its menu button, per area. */
  private readonly drawerLabels = computed(() => DRAWER_LABELS[this.area() ?? 'none']);
  protected readonly drawerLabel = computed(() => this.drawerLabels().drawer);
  protected readonly drawerOpenLabel = computed(() => this.drawerLabels().open);
  /** Window shown in the open project, for the project switcher. */
  protected readonly page = computed(() => projectPageOf(this.url()) ?? '');
  private readonly menuButton = viewChild<ElementRef<HTMLElement>>('menuButton');

  constructor() {
    const subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.url.set(this.router.url);
        if (this.sidebar.drawerOpen()) {
          this.closeDrawer();
        }
      });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
    // The Source code link comes from the public configuration: read it again when the menu opens after a failure.
    this.auth.ensureConfig();
    effect(() => {
      if (this.menuOpen()) {
        untracked(() => this.auth.ensureConfig());
      }
    });
    effect(() => {
      if (!this.drawerMode()) {
        untracked(() => this.sidebar.drawerOpen.set(false));
      }
    });
  }

  /**
   * `[` folds the sidebar to its rail (or opens the drawer), `]` opens or closes the assistant, as
   * long as no text field has the focus.
   */
  protected onShortcut(event: KeyboardEvent): void {
    const target = event.target;
    if (
      (event.key !== SIDEBAR_SHORTCUT && event.key !== ASSISTANT_SHORTCUT) ||
      // AltGr types `[` and `]` on AZERTY and other layouts; Windows reports it as Ctrl+Alt.
      ((event.ctrlKey || event.altKey) && !event.getModifierState('AltGraph')) ||
      event.metaKey ||
      event.defaultPrevented ||
      (target instanceof HTMLElement && tuiIsElementEditable(target))
    ) {
      return;
    }
    if (event.key === ASSISTANT_SHORTCUT) {
      if (this.assistant.open()) {
        event.preventDefault();
        this.closeAssistant();
      } else if (this.assistantOffered()) {
        event.preventDefault();
        this.assistant.open.set(true);
      }
      return;
    }
    if (this.area() === null && !this.drawerMode()) {
      return;
    }
    event.preventDefault();
    if (this.drawerMode()) {
      if (this.sidebar.drawerOpen()) {
        this.closeDrawer();
      } else {
        this.sidebar.drawerOpen.set(true);
      }
    } else {
      this.sidebar.toggleCollapsed();
    }
  }

  protected toggleAssistant(): void {
    if (this.assistant.open()) {
      this.closeAssistant();
    } else {
      this.assistant.open.set(true);
    }
  }

  /** Closes the panel and gives the focus back to its button (the page when the button is gone). */
  protected closeAssistant(): void {
    const active = this.document.activeElement as HTMLElement | null;
    this.assistant.open.set(false);
    // Closed from the page (`]` on a card): the focus stays where it is.
    if (!active?.closest('kn-assistant-panel')) {
      return;
    }
    // The focus trap of the full-screen panel hands the focus back only when nothing has it.
    active.blur();
    afterNextRender(
      () =>
        (this.assistantButton()?.nativeElement ?? this.main().nativeElement).focus({
          preventScroll: true,
        }),
      { injector: this.injector },
    );
  }

  /**
   * Moves the keyboard to the page. The fragment alone would be resolved against the base URL and
   * leave the application.
   */
  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  /** Closes the drawer and gives the focus back to the menu button. */
  protected closeDrawer(): void {
    // The focus trap hands the focus back only when nothing has it when it goes.
    (this.document.activeElement as HTMLElement | null)?.blur();
    this.sidebar.drawerOpen.set(false);
    // Once the drawer and its focus trap are gone; the trap keeps the focus inside while it lives.
    afterNextRender(() => this.menuButton()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  protected openPage(path: '/my-tasks' | '/profile' | '/settings'): void {
    this.menuOpen.set(false);
    this.userButton().nativeElement.focus({ preventScroll: true });
    void this.router.navigate([path]);
  }

  protected logout(): void {
    this.menuOpen.set(false);
    this.lastProject.forget();
    this.auth.logout().subscribe({
      complete: () => void this.router.navigate(['/login']),
      error: () => {
        this.lastProject.forget();
        void this.router.navigate(['/login']);
      },
    });
  }
}
