// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Sidebar, SidebarSection } from './sidebar';

@Component({ template: '' })
class Blank {}

const sections: SidebarSection[] = [
  {
    id: 'main',
    label: 'main.title',
    entries: [
      { id: 'a', label: 'a', icon: '@tui.house', link: ['/a'], testId: 'entry-a' },
      {
        id: 'b',
        label: 'b',
        icon: '@tui.settings',
        link: ['/b'],
        testId: 'entry-b',
        children: [
          { id: 'b1', label: 'b1', icon: '@tui.users', link: ['/b', 1], testId: 'entry-b1' },
        ],
      },
    ],
  },
];

describe('Sidebar', () => {
  let fixture: ComponentFixture<Sidebar>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Sidebar,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([{ path: '**', component: Blank }]), provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('testId', 'side');
    fixture.componentRef.setInput('label', 'side.label');
    fixture.componentRef.setInput('sections', sections);
    fixture.componentRef.setInput('current', 'b1');
    await fixture.whenStable();
  });

  it('titles its sections and nests the sub pages of an entry under it', () => {
    expect(el('side-main')?.textContent?.trim()).toBe('main.title');
    expect(el('side')?.querySelector('nav')?.getAttribute('aria-label')).toBe('side.label');
    expect(
      el('entry-b')?.parentElement?.querySelector('.children [data-testid="entry-b1"]'),
    ).toBeTruthy();
    expect(el('entry-b1')?.getAttribute('href')).toBe('/b/1');
    expect(el('entry-b')?.classList).toContain('open');
    expect(el('entry-a')?.classList).not.toContain('open');
  });

  it('marks the current entry only', () => {
    expect(el('entry-b1')?.getAttribute('aria-current')).toBe('page');
    expect(el('entry-b')?.hasAttribute('aria-current')).toBe(false);
    expect(el('entry-a')?.classList).not.toContain('current');
  });

  it('lists the projects, teams and spaces after its own sections in the drawer only', async () => {
    expect(el('side-app')).toBeNull();
    fixture.componentRef.setInput('drawer', true);
    await fixture.whenStable();
    const titles = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('h2.section'),
      (title) => title.getAttribute('data-testid'),
    );
    expect(titles).toEqual(['side-main', 'side-app']);
    expect(el('kn-app-nav-projects')?.getAttribute('href')).toBe('/projects');
    expect(el('kn-app-nav-projects')?.closest('nav')).toBeTruthy();
    expect(el('kn-app-nav-teams')?.getAttribute('href')).toBe('/teams');
    expect(el('kn-app-nav-spaces')?.getAttribute('href')).toBe('/spaces');
  });

  it('scrolls its bottom entries with the others, pinned to the end of the list except in the drawer', async () => {
    const bottom = [
      { id: 'm', label: 'm', icon: '@tui.users', link: ['/m'], testId: 'entry-m' },
    ] as const;
    fixture.componentRef.setInput('bottom', bottom);
    await fixture.whenStable();
    const list = el('entry-m')?.closest('ul');
    expect(list?.closest('nav')).toBeTruthy();
    expect(list?.classList).toContain('bottom');
    expect((fixture.nativeElement as HTMLElement).querySelector('footer a.entry')).toBeNull();

    fixture.componentRef.setInput('drawer', true);
    await fixture.whenStable();
    expect(el('entry-m')?.closest('ul')?.classList).not.toContain('bottom');
  });

  it('keeps the separator over the fold button when nothing is kept at the bottom', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('hr')).toBeTruthy();
    expect(el('side-toggle')).toBeTruthy();
  });
});
