// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { tag } from '../../core/backlog/testing';
import { NoteTags } from './note-tags';

describe('NoteTags', () => {
  it('shows three tags in their catalogue colour and the count of the others', async () => {
    await TestBed.configureTestingModule({
      imports: [
        NoteTags,
        TranslocoTestingModule.forRoot({
          langs: { en: { tags: { more: '+{{count}}' } }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(NoteTags);
    fixture.componentRef.setInput('tags', ['Java', 'Talend', 'Front', 'Back']);
    fixture.componentRef.setInput('projectId', 5);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const tags = root.querySelectorAll<HTMLElement>('[data-testid="kn-note-tag"]');
    expect(tags.length).toBe(3);
    expect(tags[0].style.background).toBe('rgb(120, 144, 156)');
    http
      .expectOne('/api/v1/projects/5/tags?includeArchived=true')
      .flush([
        tag({ name: 'java', color: '#ff3e33' }),
        tag({ id: 2, name: 'talend', archived: true }),
      ]);
    await fixture.whenStable();
    expect(tags[0].style.background).toBe('rgb(255, 62, 51)');
    expect(tags[0].style.color).toBe('rgb(0, 0, 0)');
    expect(tags[0].classList).not.toContain('archived');
    expect(tags[1].classList).toContain('archived');
    expect(root.textContent).toContain('+1');
    expect(root.querySelector('[data-testid="kn-note-tags-more"]')).toBeTruthy();
    expect(tags[0].hasAttribute('tuihintoverflow')).toBe(true);
    http.verify();
  });

  describe('fitting the row', () => {
    let room = 0;
    let resized: (() => void)[] = [];

    // jsdom has no layout: the row is `room` px wide, a tag 10 px per letter, "+n" 20 px, and a
    // dropped tag has no box.
    beforeEach(() => {
      resized = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resized.push(callback);
          }
          observe(): void {}
          disconnect(): void {}
        },
      );
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.tagName === 'SPAN' ? 0 : room;
      });
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return (this.textContent ?? '').length * 10;
      });
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(20);
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('dropped') ? null : document.body;
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    function read(fixture: ComponentFixture<NoteTags>) {
      const root = fixture.nativeElement as HTMLElement;
      const shown = [...root.querySelectorAll<HTMLElement>('[data-testid="kn-note-tag"]')]
        .filter((label) => !label.classList.contains('dropped'))
        .map((label) => label.textContent);
      return {
        shown,
        more: root.querySelector('[data-testid="kn-note-tags-more"]')?.textContent ?? null,
        collapsed: root.querySelector('.list')!.classList.contains('collapsed'),
      };
    }

    async function render(tags: string[]) {
      await TestBed.configureTestingModule({
        imports: [
          NoteTags,
          TranslocoTestingModule.forRoot({
            langs: { en: { tags: { more: '+{{count}}' } }, fr: {} },
            translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
          }),
        ],
        providers: [provideHttpClient(), provideHttpClientTesting()],
      }).compileComponents();
      const fixture = TestBed.createComponent(NoteTags);
      fixture.componentRef.setInput('tags', tags);
      await fixture.whenStable();
      await fixture.whenStable();
      return fixture;
    }

    async function settle(fixture: ComponentFixture<NoteTags>) {
      await fixture.whenStable();
      await fixture.whenStable();
      return read(fixture);
    }

    it('keeps the tags that fit whole, a short one after a long one, then counts the others', async () => {
      room = 100;
      const row = read(await render(['backend-services', 'ui', 'api']));
      expect(row.shown).toEqual(['ui', 'api']);
      expect(row.more).toBe('+1');
      expect(row.collapsed).toBe(false);
    });

    it('leaves out a tag longer than its cap when shorter ones fit whole', async () => {
      room = 300;
      // 150 px: the row has room for it, but its 8rem cap cuts it.
      const row = read(await render(['payments-region', 'ui', 'api']));
      expect(row.shown).toEqual(['ui', 'api']);
      expect(row.more).toBe('+1');
    });

    it('shows the dropped tags again when the row gets wider', async () => {
      room = 100;
      const fixture = await render(['backend-svc', 'ui', 'api']);
      room = 300;
      resized.forEach((callback) => callback());
      const row = await settle(fixture);
      expect(row.shown).toEqual(['backend-svc', 'ui', 'api']);
      expect(row.more).toBeNull();
    });

    it('measures the new tags when they change, whatever was dropped before', async () => {
      room = 100;
      const fixture = await render(['backend-services', 'ui', 'api']);
      fixture.componentRef.setInput('tags', ['ui', 'api', 'x']);
      const row = await settle(fixture);
      expect(row.shown).toEqual(['ui', 'api', 'x']);
      expect(row.more).toBeNull();
    });

    it('asks for a whole pixel more than each rounded tag width, so a fractional tag is never cut', async () => {
      room = 600;
      // "frontend" is 80 px rounded, up to 80.5 px laid out: a box of 80 px would cut it.
      const fixture = await render(['frontend']);
      const host = fixture.nativeElement as HTMLElement;
      expect(host.style.getPropertyValue('--kn-note-tags-natural')).toBe('81px');
      expect(read(fixture).shown).toEqual(['frontend']);
    });

    it('shows every tag and no count when they all fit', async () => {
      room = 100;
      const row = read(await render(['ui', 'api']));
      expect(row.shown).toEqual(['ui', 'api']);
      expect(row.more).toBeNull();
    });

    it('shrinks the first tag when none fits whole, and keeps only the count below a few letters', async () => {
      room = 90;
      expect(read(await render(['backend-services', 'observability'])).shown).toEqual([
        'backend-services',
      ]);
      TestBed.resetTestingModule();
      room = 30;
      const narrow = read(await render(['backend-services', 'observability']));
      expect(narrow.collapsed).toBe(true);
      expect(narrow.more).toBe('+2');
    });
  });

  it('reads no catalogue for an item without tags', async () => {
    await TestBed.configureTestingModule({
      imports: [
        NoteTags,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(NoteTags);
    fixture.componentRef.setInput('tags', []);
    fixture.componentRef.setInput('projectId', 5);
    await fixture.whenStable();
    TestBed.inject(HttpTestingController).expectNone(
      '/api/v1/projects/5/tags?includeArchived=true',
    );
  });

  describe('"+n"', () => {
    @Component({
      imports: [NoteTags],
      template: `@if (inButton) {
          <button type="button"><kn-note-tags [tags]="tags" [projectId]="5" /></button>
        } @else {
          <div tabindex="0"><kn-note-tags [tags]="tags" [projectId]="5" /></div>
        }`,
    })
    class Host {
      inButton = false;
      readonly tags = ['Java', 'Talend', 'Front', 'Back'];
    }

    async function render(inButton: boolean): Promise<HTMLElement> {
      await TestBed.configureTestingModule({
        imports: [
          Host,
          TranslocoTestingModule.forRoot({
            langs: {
              en: {
                tags: {
                  more: '+{{count}}',
                  moreLabel: 'Other tags: {{tags}}',
                  listLabel: 'Tags: {{tags}}',
                },
              },
              fr: {},
            },
            translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
          }),
        ],
        providers: [provideHttpClient(), provideHttpClientTesting()],
      }).compileComponents();
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.inButton = inButton;
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('is focusable with the hidden tags as its name when the note is in no button, even in a focusable box', async () => {
      const root = await render(false);
      const more = root.querySelector('[data-testid="kn-note-tags-more"]')!;
      expect(more.getAttribute('tabindex')).toBe('0');
      expect(more.getAttribute('role')).toBe('img');
      expect(more.getAttribute('aria-label')).toBe('Other tags: Back');
      expect(root.querySelector('div')!.hasAttribute('id')).toBe(false);
    });

    it('is not focusable inside a button, whose focus shows its hint', async () => {
      const root = await render(true);
      const more = root.querySelector('[data-testid="kn-note-tags-more"]')!;
      expect(more.hasAttribute('tabindex')).toBe(false);
      expect(more.hasAttribute('aria-label')).toBe(false);
      const button = root.querySelector('button')!;
      expect(button.id).not.toBe('');
      const description = root.querySelector(`#${button.getAttribute('aria-describedby')}`);
      expect(description?.textContent?.trim()).toBe('Tags: Java, Talend, Front, Back');
    });

    it('keeps the tag list out of the name of a button without a label of its own', async () => {
      const button = (await render(true)).querySelector('button')!;
      expect(button.hasAttribute('aria-label')).toBe(false);
      const named = button.cloneNode(true) as HTMLElement;
      named.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
      expect(named.textContent).not.toContain('Tags:');
      expect(button.textContent).toContain('Tags:');
    });

    it('gives the button its own description back when the tags are destroyed', async () => {
      await TestBed.configureTestingModule({
        imports: [
          Host,
          TranslocoTestingModule.forRoot({
            langs: { en: {}, fr: {} },
            translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
          }),
        ],
        providers: [provideHttpClient(), provideHttpClientTesting()],
      }).compileComponents();
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.inButton = true;
      fixture.detectChanges();
      await fixture.whenStable();
      const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
      button.setAttribute('aria-describedby', `own ${button.getAttribute('aria-describedby')}`);
      fixture.destroy();
      expect(button.getAttribute('aria-describedby')).toBe('own');
    });
  });
});
