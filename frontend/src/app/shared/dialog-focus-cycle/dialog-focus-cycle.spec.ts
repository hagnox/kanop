// SPDX-License-Identifier: AGPL-3.0-only
import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogFocusCycle } from './dialog-focus-cycle';

@Component({
  imports: [DialogFocusCycle],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div knDialogFocusCycle>
      <button data-testid="page">Page</button>
      <tui-modal tabindex="0" data-testid="modal">
        <tui-dialog>
          <button data-testid="close">Close</button>
          <button data-testid="hidden" hidden>Hidden</button>
          <button data-testid="keep">Keep editing</button>
          <button data-testid="discard">Discard</button>
          <button data-testid="skipped" tabindex="-1">Skipped</button>
        </tui-dialog>
      </tui-modal>
    </div>
  `,
})
class Host {}

describe('DialogFocusCycle', () => {
  let root: HTMLElement;
  const get = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
  const tab = (shiftKey = false) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    document.activeElement!.dispatchEvent(event);
    return event;
  };

  // jsdom has no layout, hence no checkVisibility: an element counts as visible unless hidden.
  beforeAll(() => {
    HTMLElement.prototype.checkVisibility = function (this: HTMLElement) {
      return !this.closest('[hidden]');
    };
  });

  afterAll(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).checkVisibility;
  });

  beforeEach(async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
  });

  afterEach(() => root.remove());

  it('sends Tab from the last element of the dialog back to the first one', () => {
    get('discard').focus();
    expect(tab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(get('close'));
  });

  it('sends Shift+Tab from the first element of the dialog to the last one', () => {
    get('close').focus();
    expect(tab(true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(get('discard'));
  });

  it('leaves Tab between the elements of the dialog to the browser', () => {
    get('keep').focus();
    expect(tab().defaultPrevented).toBe(false);
    expect(tab(true).defaultPrevented).toBe(false);
  });

  it('takes the focus into the dialog from the modal host Taiga focuses on opening', () => {
    get('modal').focus();
    tab();
    expect(document.activeElement).toBe(get('close'));
    get('modal').focus();
    tab(true);
    expect(document.activeElement).toBe(get('discard'));
  });

  it('does nothing outside a dialog', () => {
    get('page').focus();
    expect(tab().defaultPrevented).toBe(false);
  });
});
