// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TUI_BREAKPOINT, TuiBreakpointMediaKey } from '@taiga-ui/core';
import { User } from '../../../model/user';
import { Auth } from '../../auth/auth';
import { SidebarState } from './sidebar-state';

describe('SidebarState', () => {
  let service: SidebarState;
  let auth: Auth;
  const user = (id: number) => ({ id, username: `u${id}` }) as User;
  const breakpoint = signal<TuiBreakpointMediaKey>('desktopLarge');

  beforeEach(() => {
    localStorage.clear();
    breakpoint.set('desktopLarge');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TUI_BREAKPOINT, useValue: breakpoint },
      ],
    });
    service = TestBed.inject(SidebarState);
    auth = TestBed.inject(Auth);
  });

  it('starts open', () => {
    expect(service.collapsed()).toBe(false);
    expect(service.drawerOpen()).toBe(false);
  });

  it('remembers the folded state per user', () => {
    auth.me.set(user(1));
    TestBed.tick();
    service.toggleCollapsed();
    expect(service.collapsed()).toBe(true);
    expect(localStorage.getItem('kn-sidebar-collapsed-1')).toBe('true');

    auth.me.set(user(2));
    TestBed.tick();
    expect(service.collapsed()).toBe(false);

    auth.me.set(user(1));
    TestBed.tick();
    expect(service.collapsed()).toBe(true);
  });

  it('is folded below 1280 px until the user unfolds it, for the page only', () => {
    auth.me.set(user(1));
    TestBed.tick();
    breakpoint.set('desktopSmall');
    expect(service.collapsed()).toBe(true);
    service.toggleCollapsed();
    expect(service.collapsed()).toBe(false);
    expect(localStorage.getItem('kn-sidebar-collapsed-1')).toBeNull();
    breakpoint.set('desktopLarge');
    expect(service.collapsed()).toBe(false);
  });

  it('starts folded below 1280 px even when it was left open on a wide screen', () => {
    auth.me.set(user(1));
    TestBed.tick();
    service.setCollapsed(false);
    expect(localStorage.getItem('kn-sidebar-collapsed-1')).toBe('false');
    breakpoint.set('desktopSmall');
    expect(service.collapsed()).toBe(true);
    breakpoint.set('desktopLarge');
    expect(service.collapsed()).toBe(false);
  });

  it('keeps a rail stored on a wide screen folded below 1280 px', () => {
    auth.me.set(user(1));
    TestBed.tick();
    service.setCollapsed(true);
    breakpoint.set('desktopSmall');
    expect(service.collapsed()).toBe(true);
  });

  it('stores nothing while signed out', () => {
    service.setCollapsed(true);
    expect(service.collapsed()).toBe(true);
    expect(localStorage.length).toBe(0);
  });
});
