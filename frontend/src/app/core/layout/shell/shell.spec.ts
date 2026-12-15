// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Component, signal } from '@angular/core';
import { TUI_BREAKPOINT, TUI_DARK_MODE, TUI_DARK_MODE_KEY, provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../testing-root';
import { brandingSettings } from '../../admin/testing';
import { Auth } from '../../auth/auth';
import { Branding } from '../../branding/branding';
import { THEME_STORAGE_KEY } from '../../theme/theme';
import { LAST_PROJECT_STORAGE_KEY } from '../../project/last-project';
import { ProjectContext } from '../../project/project-context';
import { ScriptingAvailability } from '../../admin/scripting-availability';
import { AssistantChat } from '../../assistant/assistant-chat';
import { AssistantPanelState } from '../../assistant/assistant-panel-state';
import { Shell } from './shell';
import { of } from 'rxjs';

@Component({ template: '' })
class Blank {}

describe('Shell', () => {
  let fixture: ComponentFixture<Shell>;
  const breakpoint = signal<'mobile' | 'desktopSmall' | 'desktopLarge' | null>('desktopLarge');
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    breakpoint.set('desktopLarge');
    localStorage.removeItem(THEME_STORAGE_KEY);
    localStorage.setItem(
      LAST_PROJECT_STORAGE_KEY,
      JSON.stringify({
        userId: 1,
        id: 5,
        pkey: 'KAN',
        name: 'Kanop',
        url: '/projects/5/board?sprint=3',
      }),
    );
    await TestBed.configureTestingModule({
      imports: [
        Shell,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        { provide: ScriptingAvailability, useValue: { enabled: () => of(false) } },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TUI_DARK_MODE_KEY, useValue: THEME_STORAGE_KEY },
        { provide: TUI_BREAKPOINT, useValue: breakpoint },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
  });

  const me = { id: 1, username: 'u', email: 'u@x.io', firstName: 'Ada', lastName: 'Lovelace' };

  /** Mounting the Taiga root replaces the fixture's root element: attach it again so it can focus. */
  function mount(): void {
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
  }

  async function openUserMenu(): Promise<void> {
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    await new Promise((resolve) => setTimeout(resolve));
  }

  it('renders the header with the notifications bell and the user menu, no theme or language', () => {
    expect(el('kn-shell-header')).toBeTruthy();
    expect(el('kn-shell-user-menu-button')).toBeTruthy();
    expect(el('kn-shell-notifications-button')?.tagName).toBe('BUTTON');
    expect(el('kn-preferences-language-switch')).toBeNull();
    expect(el('kn-preferences-theme-switch')).toBeNull();
  });

  it('shows the user as a round initials avatar only, ringed, named by its hint and label', async () => {
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    await fixture.whenStable();
    const avatar = el('kn-shell-user-avatar')!.querySelector('[tuiAvatar]')!;
    expect(avatar.getAttribute('data-icon-start')).toBe('AL');
    expect(avatar.getAttribute('data-size')).toBe('m');
    expect(avatar.getAttribute('data-shape')).toBe('round');
    expect(avatar.classList).toContain('_outline');
    const button = el('kn-shell-user-menu-button')!;
    expect(button.textContent?.trim()).toBe('');
    expect(button.getAttribute('aria-label')).toBe('shell.userMenu');
    expect(el('kn-shell-user-name')).toBeNull();
  });

  it('starts the user menu with the avatar, the name and the account, then Profile, Settings, Source code and Sign out', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).me.set({ ...me, admin: true });
    TestBed.inject(HttpTestingController).expectOne('/api/v1/auth/config').flush({
      registrationEnabled: false,
      pushEnabled: false,
      oidcProviders: [],
      saml2Providers: [],
      sourceUrl: 'https://github.com/hagnox/kanop/tree/v0.17.0',
    });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    const identity = document.querySelector('[data-testid="kn-shell-user-menu-identity"]')!;
    expect(identity.querySelector('kn-user-avatar')).toBeTruthy();
    expect(
      identity.querySelector('[data-testid="kn-shell-user-menu-name"]')?.textContent?.trim(),
    ).toBe('Ada Lovelace');
    expect(
      identity.querySelector('[data-testid="kn-shell-user-menu-meta"]')?.textContent?.trim(),
    ).toBe('u · profile.info.administrator');
    const options = Array.from(
      document.querySelectorAll<HTMLElement>('tui-data-list [tuiOption]'),
    ).map((option) => option.getAttribute('data-testid'));
    expect(options).toEqual([
      'kn-shell-my-tasks-button',
      'kn-shell-profile-button',
      'kn-shell-settings-button',
      'kn-shell-source-link',
      'kn-shell-logout-button',
    ]);
    const separator = document.querySelector('tui-data-list hr');
    expect(separator?.previousElementSibling?.getAttribute('data-testid')).toBe(
      'kn-shell-source-link',
    );
    const source = document.querySelector<HTMLAnchorElement>(
      '[data-testid="kn-shell-source-link"]',
    )!;
    expect(source.href).toBe('https://github.com/hagnox/kanop/tree/v0.17.0');
    expect(source.target).toBe('_blank');
    expect(source.rel).toBe('noopener noreferrer');
    document.querySelector<HTMLElement>('[data-testid="kn-shell-profile-button"]')?.click();
    expect(navigate).toHaveBeenCalledWith(['/profile']);
  });

  it('loads the server configuration once and leaves the source code link out until it is known', async () => {
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    expect(document.querySelector('[data-testid="kn-shell-source-link"]')).toBeNull();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/auth/config');
  });

  it('reads the server configuration again when the user menu opens after a failed read', async () => {
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    http.expectOne('/api/v1/auth/config').flush(null, { status: 502, statusText: 'Bad Gateway' });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    http.expectOne('/api/v1/auth/config').flush({
      registrationEnabled: false,
      pushEnabled: false,
      oidcProviders: [],
      saml2Providers: [],
      sourceUrl: 'https://github.com/hagnox/kanop/tree/main',
    });
    await settlePortals();
    expect(
      document.querySelector<HTMLAnchorElement>('[data-testid="kn-shell-source-link"]')?.href,
    ).toBe('https://github.com/hagnox/kanop/tree/main');
  });

  it('opens the settings hub from the user menu', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    document.querySelector<HTMLElement>('[data-testid="kn-shell-settings-button"]')?.click();
    expect(navigate).toHaveBeenCalledWith(['/settings']);
  });

  it('opens my tasks from the user menu', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    document.querySelector<HTMLElement>('[data-testid="kn-shell-my-tasks-button"]')?.click();
    expect(navigate).toHaveBeenCalledWith(['/my-tasks']);
  });

  it('names the menu after the user and focuses its first entry', async () => {
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    await openUserMenu();
    const name = document.querySelector<HTMLElement>('[data-testid="kn-shell-user-menu-name"]')!;
    const dropdown = name.closest('tui-dropdown')!;
    expect(dropdown.getAttribute('role')).toBe('dialog');
    expect(dropdown.getAttribute('aria-labelledby')).toBe(name.id);
    expect(document.activeElement?.getAttribute('data-testid')).toBe('kn-shell-my-tasks-button');
  });

  it('gives the focus back to the avatar after Escape and after opening the profile', async () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    await openUserMenu();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await settlePortals();
    expect(document.querySelector('[data-testid="kn-shell-user-menu-identity"]')).toBeNull();
    expect(document.activeElement).toBe(el('kn-shell-user-menu-button'));

    await openUserMenu();
    document.querySelector<HTMLElement>('[data-testid="kn-shell-profile-button"]')!.click();
    await settlePortals();
    expect(document.activeElement).toBe(el('kn-shell-user-menu-button'));
  });

  it('shows no role under the name of a user who is not an administrator', async () => {
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    expect(
      document.querySelector('[data-testid="kn-shell-user-menu-meta"]')?.textContent?.trim(),
    ).toBe('u');
  });

  it('leads back to the last project of this user outside a project, not inside one', async () => {
    expect(el('kn-shell-back-to-project')).toBeNull();
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    await fixture.whenStable();
    const back = el('kn-shell-back-to-project');
    expect(back?.getAttribute('href')).toBe('/projects/5/board?sprint=3');
    expect(back?.getAttribute('aria-label')).toContain('shell.backToProject');
    expect(back?.textContent).toContain('Kanop');

    TestBed.inject(ProjectContext).set({ id: 5, pkey: 'KAN', name: 'Kanop' } as never);
    await fixture.whenStable();
    expect(el('kn-shell-back-to-project')).toBeNull();
  });

  it('hides the way back remembered for another user', async () => {
    TestBed.inject(Auth).me.set({ ...me, id: 2, admin: false });
    await fixture.whenStable();
    expect(el('kn-shell-back-to-project')).toBeNull();
  });

  it('opens the user menu in the app theme, not in the dark theme of the header', async () => {
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    TestBed.inject(TUI_DARK_MODE).set(false);
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    expect(el('kn-shell-header')?.getAttribute('tuiTheme')).toBe('dark');
    const dropdown = document
      .querySelector('[data-testid="kn-shell-user-menu-identity"]')
      ?.closest('tui-dropdown');
    expect(dropdown?.getAttribute('tuiTheme')).toBe('light');
    expect(el('kn-shell-user-menu-button')?.getAttribute('tuiTheme')).toBe('dark');
  });

  it('forgets the last project on sign out even when the logout request fails', async () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    mount();
    el('kn-shell-user-menu-button')!.click();
    await settlePortals();
    document.querySelector<HTMLElement>('[data-testid="kn-shell-logout-button"]')!.click();
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).toBeNull();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/auth/logout')
      .flush(null, { status: 500, statusText: 'Server Error' });
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).toBeNull();
  });

  it('opens with a skip link that moves the focus to the page without leaving the app', () => {
    mount();
    const link = el('kn-shell-skip-link')!;
    expect(fixture.nativeElement.querySelector('a')).toBe(link);
    const click = new MouseEvent('click', { cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('kn-main');
  });

  it('links the logo back to the project list', () => {
    expect(el('kn-shell-logo')?.getAttribute('href')).toBe('/projects');
  });

  it('names the logo link after the application, which shows the mark only', () => {
    expect(el('kn-shell-logo')?.getAttribute('aria-label')).toBe('Kanop');
    expect(el('kn-app-logo-mark')).toBeTruthy();
    expect(el('kn-shell-logo')?.textContent?.trim()).toBe('');
  });

  it('shows the organisation logo for dark backgrounds, named after its product', async () => {
    TestBed.inject(Branding).set(
      brandingSettings({
        productName: 'Acme',
        logoLight: { url: '/light.png', version: 'l', mediaType: 'image/png' },
      }),
    );
    await fixture.whenStable();
    expect(el('kn-shell-logo')?.getAttribute('aria-label')).toBe('Acme');
    expect(el('kn-app-logo-image')?.getAttribute('src')).toBe(
      './api/v1/branding/assets/logo-dark?v=aa',
    );
    expect(el('kn-app-logo-mark')).toBeNull();
  });

  afterEach(() => localStorage.removeItem(LAST_PROJECT_STORAGE_KEY));

  describe('project sidebar', () => {
    const press = (key: string, target: EventTarget = document.body) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event;
    };

    beforeEach(async () => {
      localStorage.clear();
      TestBed.inject(Auth).me.set({ ...me, admin: false });
      TestBed.inject(ProjectContext).set({
        id: 5,
        pkey: 'KAN',
        name: 'Kanop',
        type: 'SCRUM',
        myRoles: [],
        apps: [],
      } as never);
      await fixture.whenStable();
    });

    it('sits beside the page in a project only, with the project switcher, teams and search', async () => {
      expect(el('kn-project-sidebar')).toBeTruthy();
      expect(el('kn-project-switcher-button')).toBeTruthy();
      expect(el('kn-team-switcher-button')).toBeTruthy();
      expect(el('kn-shell-sidebar-button')).toBeNull();
      TestBed.inject(ProjectContext).clear();
      await fixture.whenStable();
      expect(el('kn-project-sidebar')).toBeNull();
      expect(el('kn-project-switcher-button')).toBeTruthy();
    });

    it('folds to the rail with [ outside text fields, and remembers it for the user', async () => {
      const event = press('[');
      await fixture.whenStable();
      expect(event.defaultPrevented).toBe(true);
      expect(el('kn-project-sidebar-toggle')?.getAttribute('aria-expanded')).toBe('false');
      expect(localStorage.getItem('kn-sidebar-collapsed-1')).toBe('true');

      const input = document.createElement('input');
      document.body.appendChild(input);
      expect(press('[', input).defaultPrevented).toBe(false);
      expect(press('[', document.body).defaultPrevented).toBe(true);
      input.remove();
      await fixture.whenStable();
      expect(el('kn-project-sidebar-toggle')?.getAttribute('aria-expanded')).toBe('true');
    });

    it('takes [ typed with AltGr (Ctrl+Alt on Windows) but not Ctrl+[', () => {
      const altGr = new KeyboardEvent('keydown', {
        key: '[',
        ctrlKey: true,
        altKey: true,
        modifierAltGraph: true,
        bubbles: true,
        cancelable: true,
      } as KeyboardEventInit);
      document.body.dispatchEvent(altGr);
      expect(altGr.defaultPrevented).toBe(true);
      const ctrl = new KeyboardEvent('keydown', {
        key: '[',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(ctrl);
      expect(ctrl.defaultPrevented).toBe(false);
    });

    it('below 768 px, opens the sidebar in a drawer from the menu button', async () => {
      breakpoint.set('mobile');
      mount();
      await fixture.whenStable();
      expect(el('kn-project-sidebar')).toBeNull();
      const button = el('kn-shell-sidebar-button')!;
      expect(button.getAttribute('aria-expanded')).toBe('false');
      button.click();
      await settlePortals();
      const drawer = document.querySelector<HTMLElement>('[data-testid="kn-shell-sidebar-drawer"]');
      expect(drawer?.querySelector('[data-testid="kn-project-sidebar-close"]')).toBeTruthy();
      expect(button.getAttribute('aria-expanded')).toBe('true');

      drawer!.querySelector<HTMLElement>('[data-testid="kn-project-sidebar-close"]')!.click();
      await settlePortals();
      expect(document.querySelector('[data-testid="kn-shell-sidebar-drawer"]')).toBeNull();
      expect(document.activeElement).toBe(button);
    });
  });

  it('below 768 px, moves the projects, teams, spaces and portfolios into the navigation drawer', async () => {
    TestBed.inject(Auth).me.set({ ...me, admin: false });
    breakpoint.set('mobile');
    mount();
    await TestBed.inject(Router).navigateByUrl('/spaces');
    await fixture.whenStable();
    expect(el('kn-project-switcher-button')).toBeNull();
    expect(el('kn-team-switcher-button')).toBeNull();
    expect(el('kn-shell-spaces-link')).toBeNull();
    expect(el('kn-shell-portfolios-link')).toBeNull();
    expect(el('kn-shell-back-to-project')).toBeNull();
    const button = el('kn-shell-sidebar-button')!;
    expect(button.textContent?.trim()).toBe('shell.navigation.open');
    button.click();
    await settlePortals();
    const drawer = document.querySelector<HTMLElement>('[data-testid="kn-shell-sidebar-drawer"]');
    expect(drawer?.getAttribute('aria-label')).toBe('shell.navigation.label');
    expect(drawer?.querySelector('[data-testid="kn-app-sidebar"]')).toBeTruthy();
    expect(
      drawer?.querySelector('[data-testid="kn-app-nav-spaces"]')?.getAttribute('aria-current'),
    ).toBe('page');
    expect(drawer?.querySelector('[data-testid="kn-app-nav-projects"]')).toBeTruthy();
    expect(drawer?.querySelector('[data-testid="kn-app-nav-teams"]')).toBeTruthy();
    expect(drawer?.querySelector('[data-testid="kn-app-nav-portfolios"]')).toBeTruthy();
  });

  describe('assistant', () => {
    const status = { enabled: true, projectAllowed: null, capReached: false, resetsAt: null };

    function flushStatus(enabled: boolean): void {
      TestBed.inject(HttpTestingController)
        .match((request) => request.url === '/api/v1/assistant/status')
        .filter((request) => !request.cancelled)
        .forEach((request) => request.flush({ ...status, enabled }));
    }

    function flushConversations(): void {
      TestBed.inject(HttpTestingController)
        .match('/api/v1/assistant/conversations')
        .filter((request) => !request.cancelled)
        .forEach((request) => request.flush([]));
    }

    function press(key: string, target: EventTarget = document.body): KeyboardEvent {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event;
    }

    afterEach(() => TestBed.inject(AssistantPanelState).open.set(false));

    it('offers no button while the assistant is off', async () => {
      flushStatus(false);
      await fixture.whenStable();
      expect(el('kn-shell-assistant-button')).toBeNull();
      expect(press(']').defaultPrevented).toBe(false);
    });

    it('opens the panel as the outermost column from its button, between search and bell', async () => {
      flushStatus(true);
      await fixture.whenStable();
      const button = el('kn-shell-assistant-button')!;
      expect(button.getAttribute('aria-keyshortcuts')).toBe(']');
      expect(button.getAttribute('aria-expanded')).toBe('false');
      const header = el('kn-shell-header')!;
      const order = [
        ...header.querySelectorAll(
          'kn-global-search, [data-testid="kn-shell-assistant-button"], kn-notifications-menu',
        ),
      ].map((node) => node.tagName.toLowerCase());
      expect(order).toEqual(['kn-global-search', 'button', 'kn-notifications-menu']);
      button.click();
      await fixture.whenStable();
      flushConversations();
      await fixture.whenStable();
      expect(button.getAttribute('aria-expanded')).toBe('true');
      const column = el('kn-assistant-panel')!;
      expect(column.tagName).toBe('ASIDE');
      expect(column.parentElement?.lastElementChild).toBe(column);
      expect(document.documentElement.style.getPropertyValue('--kn-assistant-width')).not.toBe('');
    });

    it('toggles with ] outside text fields, and gives the focus back to its button', async () => {
      flushStatus(true);
      mount();
      await fixture.whenStable();
      expect(press(']').defaultPrevented).toBe(true);
      await fixture.whenStable();
      flushConversations();
      await fixture.whenStable();
      expect(TestBed.inject(AssistantPanelState).open()).toBe(true);
      const input = el('kn-assistant-panel-input') as HTMLTextAreaElement;
      input.value = 'list [a';
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(press(']', input).defaultPrevented).toBe(false);
      expect(TestBed.inject(AssistantPanelState).open()).toBe(true);
      input.focus();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();
      expect(TestBed.inject(AssistantPanelState).open()).toBe(false);
      expect(el('kn-assistant-panel')).toBeNull();
      expect(document.activeElement).toBe(el('kn-shell-assistant-button'));
      expect(document.documentElement.style.getPropertyValue('--kn-assistant-width')).toBe('');
    });

    it('below 768 px, opens it full screen in a modal dialog', async () => {
      breakpoint.set('mobile');
      flushStatus(true);
      mount();
      await fixture.whenStable();
      el('kn-shell-assistant-button')!.click();
      await settlePortals();
      flushConversations();
      await settlePortals();
      const dialog = document.querySelector<HTMLElement>('[data-testid="kn-assistant-panel"]');
      expect(dialog?.getAttribute('role')).toBe('dialog');
      expect(dialog?.getAttribute('aria-modal')).toBe('true');
      expect(el('kn-shell-assistant-button')?.getAttribute('aria-haspopup')).toBe('dialog');
      expect(TestBed.inject(AssistantChat).status()?.enabled).toBe(true);
    });
  });

  describe('account sidebar', () => {
    async function open(url: string, admin = false): Promise<void> {
      localStorage.clear();
      TestBed.inject(Auth).me.set({ ...me, admin });
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
    }

    it('sits beside the settings and teams pages, not beside the profile or the project list', async () => {
      await open('/teams/4', true);
      expect(el('kn-account-sidebar')).toBeTruthy();
      expect(el('kn-project-sidebar')).toBeNull();
      expect(el('kn-settings-nav-teams')?.getAttribute('aria-current')).toBe('page');
      await open('/settings/admin/users', true);
      TestBed.inject(HttpTestingController)
        .match('/api/v1/projects?scope=mine')
        .filter((request) => !request.cancelled)
        .forEach((request) => request.flush([]));
      await fixture.whenStable();
      expect(el('kn-admin-nav-users')?.getAttribute('aria-current')).toBe('page');
      await open('/profile');
      expect(el('kn-account-sidebar')).toBeNull();
      await open('/projects');
      expect(el('kn-account-sidebar')).toBeNull();
    });

    it('never lists the instance for a user who is not an administrator', async () => {
      await open('/settings/display');
      expect(el('kn-account-sidebar-instance')).toBeNull();
      expect(el('kn-admin-nav-users')).toBeNull();
    });

    it('folds with [ like the project sidebar', async () => {
      await open('/settings/display');
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: '[', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(el('kn-account-sidebar-toggle')?.getAttribute('aria-expanded')).toBe('false');
    });

    it('below 768 px, opens it in a drawer from the menu button', async () => {
      breakpoint.set('mobile');
      mount();
      await open('/settings/tokens');
      expect(el('kn-account-sidebar')).toBeNull();
      el('kn-shell-sidebar-button')!.click();
      await settlePortals();
      const drawer = document.querySelector<HTMLElement>('[data-testid="kn-shell-sidebar-drawer"]');
      expect(drawer?.querySelector('[data-testid="kn-account-sidebar-close"]')).toBeTruthy();
      expect(drawer?.querySelector('[data-testid="kn-settings-nav-tokens"]')).toBeTruthy();
      expect(drawer?.querySelector('[data-testid="kn-account-sidebar-personal"]')).toBeTruthy();
    });
  });
});
