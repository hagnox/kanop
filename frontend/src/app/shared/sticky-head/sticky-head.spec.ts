// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StickyHead } from './sticky-head';

@Component({
  imports: [StickyHead],
  template: `
    <div data-testid="head" style="inline-size: 200px; overflow: hidden" [knStickyHead]="board">
      <div style="inline-size: 600px; block-size: 10px"></div>
    </div>
    <div #board data-testid="board" style="inline-size: 200px; overflow-x: auto">
      <div style="inline-size: 600px; block-size: 10px"></div>
    </div>
  `,
})
class Host {}

describe('StickyHead', () => {
  let attached: HTMLElement | null = null;

  afterEach(() => attached?.remove());

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.autoDetectChanges();
    attached = fixture.nativeElement;
    document.body.append(fixture.nativeElement);
    const query = (id: string) =>
      fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    return { fixture, head: query('head'), board: query('board') };
  }

  it('marks the headers for the shared sticky style', () => {
    expect(setup().head.classList).toContain('kn-sticky-head');
  });

  it('follows the board when it scrolls sideways', () => {
    const { head, board } = setup();
    board.scrollLeft = 120;
    board.dispatchEvent(new Event('scroll'));
    expect(head.scrollLeft).toBe(board.scrollLeft);
  });

  it('scrolls the board with a sideways wheel over the headers', () => {
    const { head, board } = setup();
    head.dispatchEvent(new WheelEvent('wheel', { deltaX: 50 }));
    expect(board.scrollLeft).toBe(50);
    head.dispatchEvent(new WheelEvent('wheel', { deltaY: 30, shiftKey: true }));
    expect(board.scrollLeft).toBe(80);
  });

  it('stops following once destroyed', () => {
    const { fixture, head, board } = setup();
    fixture.destroy();
    board.scrollLeft = 90;
    board.dispatchEvent(new Event('scroll'));
    expect(head.scrollLeft).toBe(0);
  });
});
