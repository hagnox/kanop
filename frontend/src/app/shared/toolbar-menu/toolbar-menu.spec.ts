// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { ToolbarMenu, ToolbarMenuOption } from './toolbar-menu';

const OPTIONS: ToolbarMenuOption<'a' | 'b'>[] = [
  { value: 'a', label: 'Alpha', count: 3 },
  { value: 'b', label: 'Beta', count: 0 },
];

@Component({
  imports: [ToolbarMenu],
  template: `<kn-toolbar-menu
    testId="kn-menu"
    prefix="Sort by"
    [options]="options"
    [(value)]="value"
  />`,
})
class Host {
  protected readonly options = OPTIONS;
  readonly value = signal<'a' | 'b'>('a');
}

describe('ToolbarMenu', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  it('shows the prefix, the current option and its count', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sort by');
    expect(text).toContain('Alpha');
    expect(text).toContain('(3)');
  });

  it('picks another option from the menu and closes it', async () => {
    const fixture = TestBed.createComponent(Host);
    mountPortals();
    await fixture.whenStable();
    document.body.appendChild(fixture.nativeElement);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('[data-testid="kn-menu"]')!
      .click();
    await settlePortals();
    const option = document.querySelector<HTMLElement>('[data-testid="kn-menu-b"]')!;
    expect(document.querySelector('[data-testid="kn-menu-a"]')?.getAttribute('aria-current')).toBe(
      'true',
    );
    option.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('b');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="kn-menu"]')?.textContent,
    ).toContain('Beta');
  });
});
