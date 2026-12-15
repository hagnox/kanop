// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { DocOutlineStore } from '../doc-outline-store';
import { DocOutline } from './doc-outline';

@Component({ template: '' })
class Blank {}

describe('DocOutline', () => {
  let fixture: ComponentFixture<DocOutline>;
  let store: DocOutlineStore;
  const links = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DocOutline,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([{ path: ':pageId', component: Blank }]),
        DocOutlineStore,
      ],
    }).compileComponents();
    store = TestBed.inject(DocOutlineStore);
    store.show(4, [
      { id: 'kn-md-setup', text: 'Setup', level: 2 },
      { id: 'kn-md-tips', text: 'Tips', level: 3 },
    ]);
    fixture = TestBed.createComponent(DocOutline);
  });

  it('lists the sections as links to their anchor, the one being read marked', async () => {
    await fixture.whenStable();
    store.active.set('kn-md-tips');
    await fixture.whenStable();
    const nav = fixture.nativeElement.querySelector('nav');
    expect(nav.getAttribute('aria-labelledby')).toBe('kn-doc-outline-title');
    expect(links().map((link) => link.getAttribute('href'))).toEqual(['/4#setup', '/4#tips']);
    expect(links()[1].getAttribute('aria-current')).toBe('location');
    expect(links()[1].classList).toContain('entry_sub');
    expect(links()[0].hasAttribute('aria-current')).toBe(false);
  });

  it('scrolls to a section on a plain click and says it was picked', async () => {
    fixture.componentRef.setInput('variant', 'menu');
    await fixture.whenStable();
    const go = vi.spyOn(store, 'go').mockImplementation(() => undefined);
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    links()[0].dispatchEvent(
      new MouseEvent('click', { button: 0, ctrlKey: true, cancelable: true }),
    );
    expect(go).not.toHaveBeenCalled();
    links()[0].click();
    expect(go).toHaveBeenCalledWith(store.entries()[0]);
    expect(picked).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('[data-testid="kn-doc-outline-menu"]')).toBeTruthy();
  });
});
