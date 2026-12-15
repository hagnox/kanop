// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TuiDropdown, provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { PopupLabel } from './popup-label';

@Component({
  imports: [PopupLabel, TuiDropdown],
  template: `
    <button type="button" tuiDropdownRole="dialog" [tuiDropdown]="menu" [(tuiDropdownOpen)]="open">
      Open
    </button>
    <ng-template #menu><p knPopupLabel>Menu title</p></ng-template>
  `,
})
class Host {
  readonly open = signal(false);
}

describe('PopupLabel', () => {
  it('names the dropdown it is rendered in after its element', async () => {
    TestBed.configureTestingModule({ providers: [provideTaiga()] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    mountPortals();
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    await settlePortals();
    const label = document.querySelector('[knPopupLabel]')!;
    const dropdown = label.closest('tui-dropdown')!;
    expect(dropdown.getAttribute('role')).toBe('dialog');
    expect(label.id).not.toBe('');
    expect(dropdown.getAttribute('aria-labelledby')).toBe(label.id);
  });
});
