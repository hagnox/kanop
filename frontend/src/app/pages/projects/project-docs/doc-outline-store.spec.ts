// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DocOutlineStore, outlineEntries } from './doc-outline-store';

@Component({ template: '' })
class Page {}

const HEADINGS = [
  { id: 'kn-md-guide', text: 'Guide', level: 1 },
  { id: 'kn-md-setup', text: 'Setup', level: 2 },
  { id: 'kn-md-usage', text: 'Usage', level: 2 },
  { id: 'kn-md-tips', text: 'Tips', level: 3 },
  { id: 'kn-md-detail', text: 'Detail', level: 4 },
];

describe('outlineEntries', () => {
  it('keeps the h2 and h3 with their anchor', () => {
    expect(outlineEntries(HEADINGS)).toEqual([
      { id: 'kn-md-setup', anchor: 'setup', text: 'Setup', level: 2 },
      { id: 'kn-md-usage', anchor: 'usage', text: 'Usage', level: 2 },
      { id: 'kn-md-tips', anchor: 'tips', text: 'Tips', level: 3 },
    ]);
  });
});

describe('DocOutlineStore', () => {
  let store: DocOutlineStore;
  let tops: Record<string, number>;
  let scrolled: string[];

  beforeEach(() => {
    tops = { 'kn-md-setup': 300, 'kn-md-usage': 600, 'kn-md-tips': 900 };
    scrolled = [];
    for (const { id } of HEADINGS) {
      const heading = document.createElement('h2');
      heading.id = id;
      heading.getBoundingClientRect = () => ({ top: tops[id] ?? 0 }) as DOMRect;
      heading.scrollIntoView = () => scrolled.push(id);
      document.body.append(heading);
    }
    TestBed.configureTestingModule({
      providers: [DocOutlineStore, provideRouter([{ path: 'docs/:pageId', component: Page }])],
    });
    store = TestBed.inject(DocOutlineStore);
  });

  afterEach(() => document.body.replaceChildren());

  it('lists nothing for a page with fewer than two sections', () => {
    store.show(2, HEADINGS.slice(0, 2));
    expect(store.entries()).toEqual([]);
    store.show(2, HEADINGS);
    expect(store.entries().map((entry) => entry.anchor)).toEqual(['setup', 'usage', 'tips']);
    expect(store.pageId()).toBe(2);
  });

  it('marks the last section whose heading reached the top', () => {
    store.show(2, HEADINGS);
    expect(store.active()).toBe('kn-md-setup');
    tops['kn-md-setup'] = -400;
    tops['kn-md-usage'] = 4;
    store.show(2, HEADINGS);
    expect(store.active()).toBe('kn-md-usage');
  });

  it('scrolls to a picked section and marks it', () => {
    store.show(2, HEADINGS);
    store.go(store.entries()[2]);
    expect(scrolled).toEqual(['kn-md-tips']);
    expect(store.active()).toBe('kn-md-tips');
  });

  it('reaches the section of the URL fragment once the page shows it', async () => {
    const usage = document.getElementById('kn-md-usage')!;
    usage.remove();
    await TestBed.inject(Router).navigateByUrl('/docs/2#usage');
    expect(scrolled).toEqual([]);
    document.body.append(usage);
    store.show(2, HEADINGS);
    expect(scrolled).toEqual(['kn-md-usage']);
    store.show(2, HEADINGS);
    expect(scrolled).toEqual(['kn-md-usage']);
  });

  it('waits for the page the address names before reaching its section', async () => {
    store.show(2, HEADINGS);
    await TestBed.inject(Router).navigateByUrl('/docs/3#usage');
    expect(scrolled).toEqual([]);
    store.clear(2);
    store.show(3, HEADINGS);
    expect(scrolled).toEqual(['kn-md-usage']);
  });

  it('brings the focus back to a section reached after editing it', () => {
    store.reach(2, 'usage');
    expect(scrolled).toEqual([]);
    store.show(2, HEADINGS);
    expect(scrolled).toEqual(['kn-md-usage']);
    expect(document.activeElement?.id).toBe('kn-md-usage');
  });

  it('ignores a clear from a page that is no longer shown', () => {
    store.show(3, HEADINGS);
    store.clear(2);
    expect(store.entries().length).toBe(3);
    store.clear(3);
    expect(store.entries()).toEqual([]);
    expect(store.pageId()).toBeNull();
  });
});
