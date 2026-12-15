// SPDX-License-Identifier: AGPL-3.0-only
import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RevealSelected, SELECTED_NOTE } from './reveal-selected';

@Component({
  imports: [RevealSelected],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <section data-testid="host" [knRevealSelected]="selected()" [knRevealTarget]="target()">
      @for (id of [1, 2]; track id) {
        <button
          type="button"
          class="kn-note"
          [class.selected]="selected() === id"
          [attr.data-testid]="'note-' + id"
          (click)="selected.set(id)"
        ></button>
      }
      <div class="row" [class.selected]="selected() === 3" data-testid="row-3"></div>
      <tui-drawer>
        <div class="kn-note selected" data-testid="in-drawer"></div>
        <button type="button" data-testid="next" (click)="selected.set(2)"></button>
      </tui-drawer>
    </section>
  `,
})
class Host {
  readonly selected = signal<number | null>(null);
  readonly target = signal(SELECTED_NOTE);
}

describe('RevealSelected', () => {
  let fixture: ComponentFixture<Host>;
  let revealed: string[];

  beforeEach(async () => {
    revealed = [];
    // jsdom has no scrollIntoView.
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value(this: HTMLElement) {
        revealed.push(this.dataset['testid'] ?? '');
      },
    });
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });

  /** A selection that does not come from a press on the page: a link, Back or Forward. */
  async function link(id: number | null): Promise<void> {
    fixture.componentInstance.selected.set(id);
    await fixture.whenStable();
  }

  /** The user presses then clicks an element, as a pointer does. */
  async function press(testid: string): Promise<void> {
    const element = el(testid);
    element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    element.click();
    await fixture.whenStable();
  }

  function el(testid: string): HTMLElement {
    return fixture.nativeElement.querySelector(`[data-testid="${testid}"]`);
  }

  function paddingEnd(target: EventTarget = el('host')): void {
    const event = new Event('transitionend', { bubbles: true });
    Object.defineProperty(event, 'propertyName', { value: 'padding-right' });
    target.dispatchEvent(event);
  }

  it('reveals a note opened from a link after render, not the one in the drawer', async () => {
    await link(2);
    expect(revealed).toEqual(['note-2']);
  });

  it('reveals it again when the drawer has finished widening the page', async () => {
    await link(1);
    paddingEnd();
    expect(revealed).toEqual(['note-1', 'note-1']);
  });

  it('ignores other transitions and transitions of inner elements', async () => {
    await link(1);
    const other = new Event('transitionend');
    Object.defineProperty(other, 'propertyName', { value: 'opacity' });
    el('host').dispatchEvent(other);
    paddingEnd(el('note-2'));
    expect(revealed).toEqual(['note-1']);
  });

  it('does not scroll a note the user clicks while the drawer is open', async () => {
    await link(1);
    revealed.length = 0;
    await press('note-2');
    paddingEnd();
    expect(fixture.componentInstance.selected()).toBe(2);
    expect(revealed).toEqual([]);
  });

  it('reveals a clicked note only once the opening drawer has narrowed the page', async () => {
    await press('note-2');
    expect(revealed).toEqual([]);
    paddingEnd();
    expect(revealed).toEqual(['note-2']);
  });

  it('reveals the next note chosen from the drawer', async () => {
    await link(1);
    revealed.length = 0;
    await press('next');
    expect(revealed).toEqual(['note-2']);
  });

  it('never scrolls once the user pressed something, and arms again on the next selection', async () => {
    await link(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    paddingEnd();
    expect(revealed).toEqual(['note-1']);
    await link(2);
    paddingEnd();
    expect(revealed).toEqual(['note-1', 'note-2', 'note-2']);
  });

  it('reveals the element named by knRevealTarget', async () => {
    fixture.componentInstance.target.set('.row.selected');
    await link(3);
    expect(revealed).toEqual(['row-3']);
  });

  it('reveals nothing when nothing is selected', async () => {
    await link(1);
    await link(null);
    paddingEnd();
    expect(revealed).toEqual(['note-1']);
  });
});
