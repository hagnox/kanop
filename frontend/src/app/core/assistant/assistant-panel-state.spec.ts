// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TUI_BREAKPOINT } from '@taiga-ui/core';
import { AssistantPanelState } from './assistant-panel-state';

describe('AssistantPanelState', () => {
  const breakpoint = signal<'mobile' | 'desktopSmall' | 'desktopLarge' | null>('desktopLarge');
  let state: AssistantPanelState;
  const width = () => document.documentElement.style.getPropertyValue('--kn-assistant-width');

  beforeEach(() => {
    breakpoint.set('desktopLarge');
    TestBed.configureTestingModule({
      providers: [{ provide: TUI_BREAKPOINT, useValue: breakpoint }],
    });
    state = TestBed.inject(AssistantPanelState);
  });

  afterEach(() => document.documentElement.style.removeProperty('--kn-assistant-width'));

  it('reserves its width on the page while docked', () => {
    state.toggle();
    TestBed.tick();
    expect(state.docked()).toBe(true);
    expect(width()).toBe('var(--kn-assistant-panel-width)');
    state.toggle();
    TestBed.tick();
    expect(width()).toBe('');
  });

  it('is a dialog over the page under 1280 px, which would keep too little room beside it', () => {
    breakpoint.set('desktopSmall');
    state.open.set(true);
    TestBed.tick();
    expect(state.overlay()).toBe(true);
    expect(state.fullScreen()).toBe(false);
    expect(state.docked()).toBe(false);
    expect(width()).toBe('');
  });

  it('reserves nothing below 768 px, where it covers the page', () => {
    breakpoint.set('mobile');
    state.open.set(true);
    TestBed.tick();
    expect(state.fullScreen()).toBe(true);
    expect(state.docked()).toBe(false);
    expect(width()).toBe('');
  });
});
