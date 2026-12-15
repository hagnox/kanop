// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SelectStart } from './select-start';

@Component({
  imports: [SelectStart],
  template: `<input knSelectStart value="A long name that does not fit" />`,
})
class Host {}

describe('SelectStart', () => {
  it('puts the caret back at the start of the value on focus', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(0);
  });
});
