// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WINDOW_BAR_HEIGHT, WindowBar } from './window-bar';

@Component({
  imports: [WindowBar],
  template: `
    @if (first()) {
      <div class="kn-window-bar" data-testid="first" style="position: sticky"></div>
    }
    @if (second()) {
      <div class="kn-window-bar" data-testid="second" style="position: sticky"></div>
    }
  `,
})
class Host {
  readonly first = signal(true);
  readonly second = signal(false);
}

describe('WindowBar', () => {
  const observers = new Map<Element, ResizeObserverCallback>();
  let disconnected: Element[];

  beforeEach(() => {
    observers.clear();
    disconnected = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private target: Element | null = null;
        constructor(private readonly callback: ResizeObserverCallback) {}
        observe(target: Element) {
          this.target = target;
          observers.set(target, this.callback);
        }
        disconnect() {
          if (this.target) {
            disconnected.push(this.target);
          }
        }
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty(WINDOW_BAR_HEIGHT);
  });

  const published = () => document.documentElement.style.getPropertyValue(WINDOW_BAR_HEIGHT);

  function resize(element: Element, height: number) {
    element.getBoundingClientRect = () => new DOMRect(0, 64, 1000, height);
    observers.get(element)!([], {} as ResizeObserver);
  }

  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const bar = (id: string): Element =>
      fixture.nativeElement.querySelector(`[data-testid="${id}"]`);
    return { fixture, bar };
  }

  it('publishes the height of the bar as it wraps and unwraps', () => {
    const { bar } = render();
    expect(published()).toBe('0px');
    resize(bar('first'), 97);
    expect(published()).toBe('97px');
    resize(bar('first'), 53);
    expect(published()).toBe('53px');
  });

  it('publishes 0 for a bar that does not stick (a phone, where it scrolls away)', () => {
    const { bar } = render();
    const first = bar('first') as HTMLElement;
    first.style.position = 'static';
    resize(first, 229);
    expect(published()).toBe('0px');
    first.style.position = 'sticky';
    resize(first, 229);
    expect(published()).toBe('229px');
  });

  it('keeps the tallest bar while two are on the page, and removes the variable with the last', () => {
    const { fixture, bar } = render();
    const first = bar('first');
    resize(first, 53);
    fixture.componentInstance.second.set(true);
    fixture.detectChanges();
    const second = bar('second');
    resize(second, 141);
    expect(published()).toBe('141px');

    fixture.componentInstance.second.set(false);
    fixture.detectChanges();
    expect(published()).toBe('53px');
    fixture.componentInstance.first.set(false);
    fixture.detectChanges();
    expect(published()).toBe('');
    expect(disconnected).toEqual([second, first]);
  });
});
