// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { AlertPlacement } from './alert-placement';

describe('AlertPlacement', () => {
  let button: HTMLButtonElement;
  const flush = () => new Promise((resolve) => setTimeout(resolve));
  const placed = () => document.body.dataset['knAlerts'];

  beforeAll(() => TestBed.inject(AlertPlacement).start());

  beforeEach(() => {
    button = document.createElement('button');
    document.body.append(button);
  });

  afterEach(() => {
    document.body.querySelectorAll('tui-notification-alert, tui-dialog').forEach((e) => e.remove());
    button.remove();
    delete document.body.dataset['knAlerts'];
    document.body.style.removeProperty('--kn-alerts-lift');
  });

  function box(element: HTMLElement, left: number, top: number, width: number, height: number) {
    element.getBoundingClientRect = () =>
      ({ left, top, right: left + width, bottom: top + height }) as DOMRect;
  }

  function alert(top: number): HTMLElement {
    const element = document.createElement('tui-notification-alert');
    Object.defineProperties(element, {
      offsetParent: { value: null },
      offsetLeft: { value: 70 },
      offsetTop: { value: top },
      offsetWidth: { value: 290 },
      offsetHeight: { value: 190 },
    });
    document.body.append(element);
    return element;
  }

  it('lifts the stack above the focused element it covers until the last one has left', async () => {
    box(button, 50, 630, 24, 24);
    button.focus();

    const shown = alert(610);
    await flush();
    expect(placed()).toBe('lift');
    // 610 + 190 - 630 + 8 px gap, plus the alert's own bottom margin (none here).
    expect(document.body.style.getPropertyValue('--kn-alerts-lift')).toBe('178px');

    shown.remove();
    await flush();
    expect(placed()).toBeUndefined();
    expect(document.body.style.getPropertyValue('--kn-alerts-lift')).toBe('');
  });

  it('sends the stack to the top when lifted it would leave the screen', async () => {
    box(button, 50, 100, 24, 24);
    button.focus();

    alert(50);
    await flush();

    expect(placed()).toBe('top');
  });

  it('leaves the stack alone while a closing dialog keeps the focus on its modal', async () => {
    const modal = document.createElement('tui-modal');
    modal.tabIndex = -1;
    document.body.append(modal);
    box(modal, 0, 0, 375, 812);
    modal.focus();

    alert(610);
    await flush();

    expect(placed()).toBeUndefined();
    modal.remove();
  });

  it('leaves the stack at the bottom when the focused element is clear of it', async () => {
    box(button, 50, 100, 24, 24);
    button.focus();

    alert(610);
    await flush();

    expect(placed()).toBeUndefined();
  });

  it('leaves the stack alone while the focus is in a dropdown', async () => {
    const dropdown = document.createElement('tui-dropdown');
    dropdown.append(button);
    document.body.append(dropdown);
    box(button, 50, 630, 24, 24);
    button.focus();

    alert(610);
    await flush();

    expect(placed()).toBeUndefined();
    dropdown.remove();
  });

  it('waits for an open dialog to leave and for the focus to come back', async () => {
    box(button, 50, 630, 24, 24);
    const dialog = document.createElement('tui-dialog');
    document.body.append(dialog);
    alert(610);
    await flush();
    expect(placed()).toBeUndefined();

    dialog.remove();
    await flush();
    expect(placed()).toBeUndefined();

    button.focus();
    expect(placed()).toBe('lift');
  });
});
