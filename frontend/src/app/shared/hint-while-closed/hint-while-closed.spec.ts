// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TuiDropdown, TuiHint, TuiHintDirective, TuiHintHover, provideTaiga } from '@taiga-ui/core';
import { mountPortals } from '../../core/testing-root';
import { HintWhileClosed } from './hint-while-closed';

@Component({
  imports: [HintWhileClosed, TuiDropdown, TuiHint],
  template: `
    <button type="button" [tuiDropdown]="menu" [(tuiDropdownOpen)]="open">
      <span tuiHintOverflow knHintWhileClosed>A long name</span>
    </button>
    <ng-template #menu><p>Menu</p></ng-template>
  `,
})
class Host {
  readonly open = signal(false);
  readonly hover = viewChild.required(TuiHintHover);
  readonly hint = viewChild.required(TuiHintDirective);
}

describe('HintWhileClosed', () => {
  it('closes the hint and keeps it off while the dropdown is open', async () => {
    TestBed.configureTestingModule({ providers: [provideTaiga()] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    mountPortals();
    const host = fixture.componentInstance;
    const toggle = vi.spyOn(host.hint(), 'toggle');
    expect(host.hover().enabled).toBe(true);

    host.open.set(true);
    await fixture.whenStable();
    expect(toggle).toHaveBeenCalledWith(false);
    expect(host.hover().enabled).toBe(false);

    host.open.set(false);
    await fixture.whenStable();
    expect(host.hover().enabled).toBe(true);
  });
});
