// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { PageSearch } from './page-search';

@Component({
  imports: [PageSearch],
  template: `<kn-page-search label="Search stories" testId="kn-search" [(value)]="text" />`,
})
class Host {
  readonly text = signal('');
}

describe('PageSearch', () => {
  it('binds the typed text both ways', async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('[data-testid="kn-search"]')!;
    expect(input.getAttribute('aria-label')).toBe('Search stories');
    expect(input.placeholder).toBe('Search stories');
    input.value = 'login';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.text()).toBe('login');
    fixture.componentInstance.text.set('');
    await fixture.whenStable();
    expect(input.value).toBe('');
  });
});
