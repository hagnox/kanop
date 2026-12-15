// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScrollsSideways } from './scrolls-sideways';

@Component({
  imports: [ScrollsSideways],
  template: `<div knScrollsSideways><div class="content"></div></div>`,
})
class Host {}

describe('ScrollsSideways', () => {
  let resized: () => void;
  const observed: Element[] = [];

  beforeEach(() => {
    observed.length = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(element: Element) {
          observed.push(element);
        }
        disconnect() {}
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  async function scroller(scrollWidth: number, clientWidth: number) {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement.querySelector('[knScrollsSideways]');
    Object.defineProperty(element, 'scrollWidth', { value: scrollWidth, configurable: true });
    Object.defineProperty(element, 'clientWidth', { value: clientWidth, configurable: true });
    resized();
    fixture.detectChanges();
    return element;
  }

  it('marks a scroller whose content is wider than it', async () => {
    const element = await scroller(784, 387);
    expect(element.classList).toContain('kn-scrolls-sideways');
  });

  it('leaves a scroller whose content fits, a rounding pixel included', async () => {
    const element = await scroller(961, 960);
    expect(element.classList).not.toContain('kn-scrolls-sideways');
  });

  it('watches the content too, whose width follows the columns', async () => {
    const element = await scroller(960, 960);
    expect(observed).toEqual([element, element.firstElementChild]);
  });
});
