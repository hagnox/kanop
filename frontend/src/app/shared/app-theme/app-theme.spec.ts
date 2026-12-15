// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  TUI_DARK_MODE,
  TUI_DROPDOWN_OPTIONS,
  TuiDropdown,
  TuiDropdownOptionsDirective,
  tuiDropdownOptionsProvider,
} from '@taiga-ui/core';
import { AppTheme } from './app-theme';

@Component({
  imports: [AppTheme],
  template: '<div tuiTheme="dark"><span knAppTheme data-testid="target"></span></div>',
})
class Host {}

@Component({
  imports: [AppTheme],
  providers: [tuiDropdownOptionsProvider({ appearance: 'dropdown-navigation' })],
  template: '<span knAppTheme></span>',
})
class NavigationHost {}

@Component({
  imports: [AppTheme, TuiDropdown],
  providers: [tuiDropdownOptionsProvider({ appearance: 'dropdown-navigation' })],
  template: '<span knAppTheme tuiDropdownAlign="end"></span>',
})
class AlignedHost {}

describe('AppTheme', () => {
  it('follows the app theme inside a dark container', () => {
    const fixture = TestBed.createComponent(Host);
    const dark = TestBed.inject(TUI_DARK_MODE);
    dark.set(false);
    fixture.detectChanges();
    const target = fixture.nativeElement.querySelector('[data-testid="target"]') as HTMLElement;
    expect(target.getAttribute('tuiTheme')).toBe('light');
    dark.set(true);
    fixture.detectChanges();
    expect(target.getAttribute('tuiTheme')).toBe('dark');
  });

  it('gives the dropdowns of its trigger the default appearance, not the header one', () => {
    const fixture = TestBed.createComponent(NavigationHost);
    fixture.detectChanges();
    const wrapper = fixture.debugElement.children[0];
    expect(wrapper.injector.get(TUI_DROPDOWN_OPTIONS).appearance).toBe('');
  });

  it('also resets the appearance its own dropdown options take from the header', () => {
    const fixture = TestBed.createComponent(AlignedHost);
    fixture.detectChanges();
    const options = fixture.debugElement.children[0].injector.get(TuiDropdownOptionsDirective);
    expect(options.appearance).toBe('');
    expect(options.align).toBe('end');
  });
});
