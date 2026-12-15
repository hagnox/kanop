// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TuiHintDirective, provideTaiga } from '@taiga-ui/core';
import { ClampHint } from './clamp-hint';

@Component({
  imports: [ClampHint],
  template: `<span knClampHint>Very long name</span>`,
})
class Host {}

describe('ClampHint', () => {
  async function hover(size: Partial<Record<keyof Element, number>>) {
    await TestBed.configureTestingModule({ providers: [provideTaiga()] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const debug = fixture.debugElement.query(By.directive(ClampHint));
    Object.entries(size).forEach(([key, value]) =>
      Object.defineProperty(debug.nativeElement, key, { value }),
    );
    debug.nativeElement.dispatchEvent(new Event('mouseenter'));
    return debug.injector.get(TuiHintDirective).content();
  }

  it('hints the full text when the height is cut', async () => {
    expect(await hover({ scrollHeight: 60, clientHeight: 45 })).toBe('Very long name');
  });

  it('hints the full text when the width is cut', async () => {
    expect(await hover({ scrollWidth: 120, clientWidth: 80 })).toBe('Very long name');
  });

  it('shows no hint when everything fits', async () => {
    expect(await hover({ scrollHeight: 45, clientHeight: 45 })).toBe('');
  });
});
