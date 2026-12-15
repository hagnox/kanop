// SPDX-License-Identifier: AGPL-3.0-only
import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { TUI_BREAKPOINT } from '@taiga-ui/core';
import { Auth } from '../../auth/auth';
import { instanceKey } from '../../instance-key';

const KEY = 'kn-sidebar-collapsed';

/** Key that folds or unfolds the sidebar (or opens the drawer), outside text fields. */
export const SIDEBAR_SHORTCUT = '[';

/**
 * Open / folded state of the project sidebar. Folded to the icon rail is a per-user view
 * preference kept in this browser (one key per user id, so two accounts on one browser keep their
 * own); the drawer used below 768 px is never remembered. Below 1280 px, where the open panel left
 * the planning board one sprint column, the sidebar starts folded whatever was stored on a wide
 * screen, and unfolding it there lasts for the page only.
 */
@Service()
export class SidebarState {
  private readonly auth = inject(Auth);
  private readonly userId = computed(() => this.auth.me()?.id ?? null);

  private readonly breakpoint = inject(TUI_BREAKPOINT);
  private readonly wide = computed(() => this.breakpoint() === 'desktopLarge');
  private readonly chosen = signal<boolean | null>(null);
  private readonly chosenNarrow = signal<boolean | null>(null);

  readonly collapsed = computed(() =>
    this.wide() ? (this.chosen() ?? false) : (this.chosenNarrow() ?? true),
  );
  readonly drawerOpen = signal(false);

  constructor() {
    effect(() => {
      const id = this.userId();
      untracked(() => this.chosen.set(id === null ? null : read(id)));
    });
  }

  toggleCollapsed(): void {
    this.setCollapsed(!this.collapsed());
  }

  setCollapsed(collapsed: boolean): void {
    if (!this.wide()) {
      this.chosenNarrow.set(collapsed);
      return;
    }
    this.chosen.set(collapsed);
    const id = this.userId();
    if (id === null) {
      return;
    }
    try {
      localStorage.setItem(storageKey(id), String(collapsed));
    } catch {
      // Storage unavailable (private window, blocked site data): the state lasts for the page.
    }
  }
}

function storageKey(userId: number): string {
  return instanceKey(`${KEY}-${userId}`);
}

function read(userId: number): boolean | null {
  try {
    const value = localStorage.getItem(storageKey(userId));
    return value === null ? null : value === 'true';
  } catch {
    return null;
  }
}
