// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Project } from '../../../model/project';
import { searchHit, searchResults } from '../../global-search/testing';
import { tag } from '../../backlog/testing';
import { ProjectContext } from '../../project/project-context';
import { SEARCH_DEBOUNCE_MS } from '../../search';
import { mountPortals, settlePortals } from '../../testing-root';
import { GlobalSearch } from './global-search';

@Component({ template: '' })
class Blank {}

const afterDebounce = () => new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_MS + 50));

describe('GlobalSearch', () => {
  let fixture: ComponentFixture<GlobalSearch>;
  let http: HttpTestingController;
  /** The field lives in the fixture, the results in the Taiga portal. */
  const el = (testId: string) => {
    const selector = `[data-testid="${testId}"]`;
    return (
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector) ??
      document.querySelector<HTMLElement>(selector)
    );
  };
  const input = () => el('kn-global-search-input') as HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        GlobalSearch,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GlobalSearch);
    await fixture.whenStable();
    mountPortals();
    // mountPortals() detached the fixture from the document; focus needs it attached.
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    http.verify();
    (fixture.nativeElement as HTMLElement).remove();
  });

  async function type(text: string): Promise<void> {
    input().focus();
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await settlePortals();
  }

  /**
   * The debounce only starts once change detection hands the new request to toObservable, which
   * can come well after a fixed delay on a loaded machine: wait for the request itself.
   */
  function searchRequest() {
    return vi.waitFor(
      () => {
        TestBed.tick();
        return http.expectOne((request) => request.url === '/api/v1/search');
      },
      { timeout: 5000, interval: 20 },
    );
  }

  async function answer(results = searchResults()): Promise<void> {
    (await searchRequest()).flush(results);
    await settlePortals();
  }

  it('waits for two characters, then searches once the typing pauses', async () => {
    await type('l');
    TestBed.tick();
    await afterDebounce();
    http.expectNone('/api/v1/search?q=l');
    expect(el('kn-global-search-panel')).toBeNull();

    await type('lo');
    await type('log');
    const request = await searchRequest();
    expect(request.request.params.get('q')).toBe('log');
    request.flush(searchResults());
    await settlePortals();
    expect(el('kn-global-search-panel')).not.toBeNull();
    expect(el('kn-global-search-empty')?.textContent).toContain('search.empty');
  });

  it('lists the results grouped by type, each a link to its details', async () => {
    await type('login');
    await answer(
      searchResults(
        [searchHit({ id: 40, projectId: 5, name: 'Login page' })],
        [searchHit({ type: 'TASK', id: 7, projectId: 5, sprintId: 3, storyId: 40 })],
        [searchHit({ type: 'FEATURE', id: 2, uid: 4, projectId: 5, state: 'IN_PROGRESS' })],
        true,
        [searchHit({ type: 'DOC_PAGE', id: 9, uid: 4, projectId: 5, name: 'Install guide' })],
      ),
    );

    const groups = document.querySelectorAll('[data-testid^="kn-global-search-group-"]');
    expect(Array.from(groups).map((group) => group.getAttribute('data-testid'))).toEqual([
      'kn-global-search-group-stories',
      'kn-global-search-group-tasks',
      'kn-global-search-group-features',
      'kn-global-search-group-pages',
    ]);
    const story = el('kn-global-search-result-story-40')!;
    expect(story.getAttribute('href')).toBe('/projects/KAN/backlog?story=40');
    expect(story.textContent).toContain('KAN-12');
    expect(story.textContent).toContain('Login page');
    expect(story.textContent).toContain('backlog.state.ACCEPTED');
    expect(el('kn-global-search-result-task-7')?.getAttribute('href')).toBe(
      '/projects/KAN/board?task=7',
    );
    const feature = el('kn-global-search-result-feature-2')!;
    expect(feature.getAttribute('href')).toBe('/projects/KAN/features?feature=2');
    expect(feature.textContent).toContain('KAN-F4');
    expect(feature.textContent).toContain('backlog.featureState.IN_PROGRESS');
    const page = el('kn-global-search-result-doc_page-9')!;
    expect(page.getAttribute('href')).toBe('/projects/KAN/docs/9');
    expect(page.textContent).toContain('KAN-D4');
    expect(page.textContent).toContain('Install guide');
    expect(page.querySelector('[tuiBadge]')).toBeNull();
    expect(el('kn-global-search-more-stories')).not.toBeNull();
    expect(el('kn-global-search-more-tasks')).toBeNull();
    expect(el('kn-global-search-status')?.textContent).toContain('search.count');
  });

  it('shows the excerpt of a result as plain text', async () => {
    await type('keycloak');
    await answer(
      searchResults([searchHit({ id: 40, excerpt: '…sign in with <b>Keycloak</b> so that…' })]),
    );

    const excerpt = el('kn-global-search-excerpt-story-40')!;
    expect(excerpt.textContent?.trim()).toBe('…sign in with <b>Keycloak</b> so that…');
    expect(excerpt.querySelector('b')).toBeNull();
    expect(el('kn-global-search-excerpt-story-1')).toBeNull();
  });

  it('shows the tags of a result in the colours of its project', async () => {
    await type('login');
    await answer(searchResults([searchHit({ id: 40, projectId: 7, tags: ['UX'] })]));
    http
      .expectOne('/api/v1/projects/7/tags?includeArchived=true')
      .flush([tag({ name: 'UX', color: '#27d285', projectId: 7 })]);
    await settlePortals();
    const chip = document.querySelector<HTMLElement>(
      '[data-testid="kn-global-search-result-story-40"] [data-testid="kn-note-tag"]',
    )!;
    expect(chip.textContent).toBe('UX');
    expect(chip.style.background).toBe('rgb(39, 210, 133)');
  });

  it('searches again with the chosen type', async () => {
    await type('login');
    await answer(searchResults([searchHit({ id: 40 })]));

    el('kn-global-search-type-doc_page')!.click();
    const request = await searchRequest();
    expect(request.request.params.get('type')).toBe('DOC_PAGE');
    expect(request.request.params.has('projectId')).toBe(false);
    request.flush(searchResults());
    await settlePortals();
    expect(el('kn-global-search-here-filter')).toBeNull();
  });

  it('in a project, offers to search that project only', async () => {
    TestBed.inject(ProjectContext).project.set({ id: 5, pkey: 'KAN' } as Project);
    await type('login');
    await answer();

    const here = el('kn-global-search-here-filter')!;
    expect(here.getAttribute('aria-pressed')).toBe('false');
    here.click();
    const request = await searchRequest();
    expect(request.request.params.get('projectId')).toBe('5');
    request.flush(searchResults());
    await settlePortals();
    expect(el('kn-global-search-here-filter')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('appends the next page of a group with its "more" button', async () => {
    await type('report');
    await answer(
      searchResults([searchHit({ id: 40 })], [searchHit({ type: 'TASK', id: 7 })], [], true),
    );

    el('kn-global-search-more-stories')!.click();
    await settlePortals();
    const request = http.expectOne((r) => r.url === '/api/v1/search');
    expect(request.request.params.get('type')).toBe('STORY');
    expect(request.request.params.get('page')).toBe('1');
    request.flush(searchResults([searchHit({ id: 41, uid: 13 })]));
    await settlePortals();

    expect(el('kn-global-search-result-story-40')).not.toBeNull();
    expect(el('kn-global-search-result-story-41')).not.toBeNull();
    expect(el('kn-global-search-result-task-7')).not.toBeNull();
    expect(el('kn-global-search-more-stories')).toBeNull();
    expect(document.activeElement).toBe(el('kn-global-search-result-story-41'));
  });

  it('searches again when the same text is typed after a shorter one', async () => {
    await type('keycloak');
    await answer(searchResults([searchHit({ id: 40 })]));
    await type('k');
    await type('keycloak');
    await answer(searchResults([searchHit({ id: 40 })]));
    expect(el('kn-global-search-result-story-40')).not.toBeNull();
  });

  it('says when the filters hide every result and clears them', async () => {
    await type('realm');
    await answer(searchResults([searchHit({ id: 40 })]));
    el('kn-global-search-type-feature')!.click();
    await answer();

    expect(el('kn-global-search-empty')?.textContent).toContain('search.emptyFiltered');
    el('kn-global-search-clear-filters')!.click();
    const request = await searchRequest();
    expect(request.request.params.has('type')).toBe(false);
    request.flush(searchResults([searchHit({ id: 40 })]));
    await settlePortals();
    expect(el('kn-global-search-type-all')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(el('kn-global-search-type-all'));
  });

  it('goes up from the first result to the type filter and back down', async () => {
    await type('login');
    await answer(searchResults([searchHit({ id: 40 })]));
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settlePortals();
    const first = el('kn-global-search-result-story-40')!;
    expect(document.activeElement).toBe(first);

    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(el('kn-global-search-type-all'));
    el('kn-global-search-type-all')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    expect(document.activeElement).toBe(first);
  });

  it('opens a chosen result and closes the list', async () => {
    const router = TestBed.inject(Router);
    await type('login');
    await answer(searchResults([searchHit({ id: 40, projectId: 5 })]));

    el('kn-global-search-result-story-40')!.click();
    await fixture.whenStable();
    await settlePortals();

    expect(router.url).toBe('/projects/KAN/backlog?story=40');
    expect(el('kn-global-search-panel')).toBeNull();
    expect(document.activeElement).not.toBe(input());
  });

  it('moves from the field into the results with the arrow keys', async () => {
    await type('login');
    await answer(searchResults([searchHit({ id: 40 }), searchHit({ id: 41, uid: 13 })]));

    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settlePortals();

    expect(document.activeElement).toBe(el('kn-global-search-result-story-40'));
  });

  it('shows a failed search with a retry', async () => {
    await type('login');
    (await searchRequest()).flush(null, { status: 500, statusText: 'Server error' });
    await settlePortals();
    expect(el('kn-global-search-error')).not.toBeNull();

    el('kn-global-search-retry-button')!.click();
    await settlePortals();
    http.expectOne((r) => r.url === '/api/v1/search').flush(searchResults([searchHit()]));
    await settlePortals();
    expect(el('kn-global-search-error')).toBeNull();
    expect(el('kn-global-search-result-story-1')).not.toBeNull();
  });

  it('says why when the server stops a search at its time limit', async () => {
    await type('login');
    (await searchRequest()).flush(
      { code: 'SEARCH_TIMEOUT' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await settlePortals();
    expect(el('kn-global-search-error')?.textContent).toContain('search.timeout');
  });

  it('focuses the field on "/" unless the user is typing elsewhere', async () => {
    const other = document.createElement('input');
    document.body.appendChild(other);
    other.focus();
    other.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    expect(document.activeElement).toBe(other);
    other.remove();

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }),
    );
    expect(document.activeElement).not.toBe(input());

    const slash = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    document.body.dispatchEvent(slash);
    await settlePortals();
    expect(document.activeElement).toBe(input());
    expect(slash.defaultPrevented).toBe(true);
    expect(input().getAttribute('aria-keyshortcuts')).toBe('/');
  });

  it('on a narrow window, the icon widens the field and gives it the focus', async () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).not.toContain('expanded');
    expect(el('kn-global-search-button')?.getAttribute('aria-label')).toBe('search.label');

    el('kn-global-search-button')!.click();
    await settlePortals();

    expect(host.classList).toContain('expanded');
    expect(document.activeElement).toBe(input());
    input().blur();
    await settlePortals();
    expect(host.classList).not.toContain('expanded');
  });

  it('clears the field on Escape once the list is closed', async () => {
    await type('l');
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settlePortals();
    expect(input().value).toBe('');
    expect(document.activeElement).toBe(input());

    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settlePortals();
    expect(document.activeElement).not.toBe(input());
  });
});
