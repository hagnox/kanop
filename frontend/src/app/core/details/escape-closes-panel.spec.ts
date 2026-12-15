// SPDX-License-Identifier: AGPL-3.0-only
import { escapeClosesPanel } from './escape-closes-panel';

describe('escapeClosesPanel', () => {
  function escapeOn(target: HTMLElement): Event {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(event, 'target', { value: target });
    return event;
  }

  it('closes the panel when no dropdown is open', () => {
    const field = document.createElement('input');
    document.body.append(field);
    expect(escapeClosesPanel(escapeOn(field))).toBe(true);
    field.remove();
  });

  it('leaves the key to an expanded trigger', () => {
    const trigger = document.createElement('button');
    trigger.setAttribute('aria-expanded', 'true');
    document.body.append(trigger);
    expect(escapeClosesPanel(escapeOn(trigger))).toBe(false);
    trigger.remove();
  });

  it('leaves the key to a dropdown still in the page while its trigger is already collapsed', () => {
    const trigger = document.createElement('button');
    const dropdown = document.createElement('tui-dropdown');
    document.body.append(trigger, dropdown);
    expect(escapeClosesPanel(escapeOn(trigger))).toBe(false);
    trigger.remove();
    dropdown.remove();
  });
});
