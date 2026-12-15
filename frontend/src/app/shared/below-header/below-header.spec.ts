// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TUI_VIEWPORT } from '@taiga-ui/core';
import { BelowHeader } from './below-header';

@Component({
  imports: [BelowHeader],
  template: '<div knBelowHeader></div>',
})
class Host {}

describe('BelowHeader', () => {
  function viewport() {
    const fixture = TestBed.createComponent(Host);
    return fixture.debugElement.children[0].injector.get(TUI_VIEWPORT);
  }

  it('starts the viewport of the dropdowns under the shell header', () => {
    const header = document.createElement('header');
    header.setAttribute('tuiNavigationHeader', '');
    vi.spyOn(header, 'getBoundingClientRect').mockReturnValue({ bottom: 48 } as DOMRect);
    document.body.appendChild(header);
    const rect = viewport().getClientRect();
    expect(rect.top).toBe(48);
    expect(rect.bottom).toBe(window.innerHeight);
    expect(rect.height).toBe(window.innerHeight - 48);
    expect(viewport().type).not.toBe('window');
    header.remove();
  });

  it('is the whole window without a header', () => {
    const rect = viewport().getClientRect();
    expect(rect.top).toBe(0);
    expect(rect.width).toBe(window.innerWidth);
  });
});
