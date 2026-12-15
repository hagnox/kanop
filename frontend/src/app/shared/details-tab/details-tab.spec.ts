// SPDX-License-Identifier: AGPL-3.0-only
import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DetailsTab } from './details-tab';
import { vi } from 'vitest';

@Component({
  imports: [DetailsTab],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <tui-tabs>
      <button knDetailsTab="panel-a" [selected]="true" data-testid="a">A</button>
      <div><button knDetailsTab="panel-b" data-testid="b">B</button></div>
    </tui-tabs>
    <div class="dropdown"><button knDetailsTab="panel-b" data-testid="copy">B</button></div>
  `,
})
class Host {}

@Component({
  imports: [DetailsTab],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <tui-tabs><button tuiTab knDetailsTab="p2" data-testid="bar2">2</button></tui-tabs>
    <tui-dropdown>
      <div><button tuiTab knDetailsTab="p1" data-testid="m1">1</button></div>
      <div><button tuiTab knDetailsTab="p2" data-testid="m2">2</button></div>
      <div><button tuiTab knDetailsTab="p3" data-testid="m3">3</button></div>
    </tui-dropdown>
  `,
})
class MenuHost {}

describe('DetailsTab', () => {
  it('gives the tabs of a Taiga tab bar their roles and leaves the More dropdown copies alone', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const get = (id: string) => root.querySelector(`[data-testid="${id}"]`)!;
    expect(root.querySelector('tui-tabs')!.getAttribute('role')).toBe('tablist');
    expect(get('a').getAttribute('role')).toBe('tab');
    expect(get('a').getAttribute('aria-selected')).toBe('true');
    expect(get('a').getAttribute('aria-controls')).toBe('panel-a');
    expect(get('b').getAttribute('role')).toBe('tab');
    expect(get('b').getAttribute('aria-selected')).toBe('false');
    expect(get('copy').hasAttribute('role')).toBe(false);
    expect(get('copy').hasAttribute('aria-selected')).toBe(false);
  });

  it('moves between the entries of the More dropdown with the arrow, Home and End keys', async () => {
    const fixture = TestBed.createComponent(MenuHost);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const get = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(event);
      return event;
    };
    const outer = vi.fn();
    root.querySelector('tui-dropdown')!.addEventListener('keydown', outer);

    get('m1').focus();
    expect(press('ArrowDown').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(get('m2'));
    press('End');
    expect(document.activeElement).toBe(get('m3'));
    press('ArrowDown');
    expect(document.activeElement).toBe(get('m3'));
    press('ArrowUp');
    expect(document.activeElement).toBe(get('m2'));
    press('Home');
    expect(document.activeElement).toBe(get('m1'));
    expect(outer).not.toHaveBeenCalled();
    expect(press('Enter').defaultPrevented).toBe(false);
    root.remove();
  });

  it('moves the focus to the tab in the bar once a More entry is chosen', async () => {
    const fixture = TestBed.createComponent(MenuHost);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const get = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;

    get('m2').click();
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(document.activeElement).toBe(get('bar2'));
    root.remove();
  });
});
