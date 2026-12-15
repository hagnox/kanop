// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_BREAKPOINT, provideTaiga } from '@taiga-ui/core';
import { Auth } from '../../../core/auth/auth';
import { provideFakeEvents } from '../../../core/events/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { DocOutlineStore } from './doc-outline-store';
import { DocTreeStore } from './doc-tree-store';
import { DocsHome } from './docs-home/docs-home';
import { ProjectDocs } from './project-docs';
import { docsProject, provideProjectDocs, SAMPLE_PAGES } from './testing';

/** The page route's own content is tested in `doc-page.spec.ts`. */
@Component({ template: '' })
class OpenPage {}

describe('ProjectDocs', () => {
  let fixture: { nativeElement: HTMLElement; whenStable(): Promise<unknown> };
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const breakpoint = signal<'desktopLarge' | 'desktopSmall' | 'mobile'>('desktopLarge');
  const PAGES = '/api/v1/projects/5/docs/pages';
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);

  const SECTIONS = [
    { id: 'kn-md-setup', text: 'Setup', level: 2 },
    { id: 'kn-md-usage', text: 'Usage', level: 2 },
    { id: 'kn-md-tips', text: 'Tips', level: 3 },
    { id: 'kn-md-detail', text: 'Detail', level: 4 },
  ];
  const layoutInjector = () =>
    (fixture as unknown as ComponentFixture<unknown>).debugElement.query(By.directive(ProjectDocs))
      .injector;

  /** At least 1440 px wide: the sections get their own column. */
  function wideScreen(): void {
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query === '(min-width: 90rem)'
        ? ({ ...matchMedia(query), matches: true } as MediaQueryList)
        : matchMedia(query),
    );
  }

  async function open(project: Project, url = '/projects/5/docs'): Promise<void> {
    TestBed.inject(ProjectContext).project.set(project);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    fixture = harness.fixture as unknown as typeof fixture;
    await fixture.whenStable();
  }

  beforeEach(async () => {
    localStorage.clear();
    breakpoint.set('desktopLarge');
    await TestBed.configureTestingModule({
      imports: [
        ProjectDocs,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(),
        { provide: TUI_BREAKPOINT, useValue: breakpoint },
        provideRouter([
          {
            path: 'projects/:id/docs',
            component: ProjectDocs,
            children: [
              { path: '', component: DocsHome },
              { path: 'reviews', component: OpenPage },
              { path: ':pageId', component: OpenPage },
              { path: ':pageId/history', component: OpenPage },
            ],
          },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
    localStorage.clear();
  });

  it('shows a skeleton, then the tree with the page count, and the create button to writers', async () => {
    await open(docsProject());
    expect(el('kn-project-docs-loading')).toBeTruthy();
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-project-docs-title')?.textContent).toContain('(5)');
    expect(el('kn-doc-tree')).toBeTruthy();
    expect(el('kn-project-docs-create-button')).toBeTruthy();
  });

  it('shows the error with a retry', async () => {
    await open(docsProject());
    http.expectOne(PAGES).flush({}, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el('kn-project-docs-error')).toBeTruthy();
    el('kn-project-docs-retry-button')!.click();
    http.expectOne(PAGES).flush([]);
    await fixture.whenStable();
    expect(el('kn-project-docs-error')).toBeNull();
  });

  it('is read only for a stakeholder', async () => {
    await open(docsProject({ myRoles: ['STAKEHOLDER'] }));
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-project-docs-create-button')).toBeNull();
    expect(el('kn-doc-tree-menu-1')).toBeNull();
  });

  it('is read only with a notice in an archived project', async () => {
    await open(docsProject({ archived: true, myRoles: ['SCRUM_MASTER'] }));
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-project-docs-archived-notice')?.textContent).toContain(
      'docs.tree.archivedNotice',
    );
    expect(el('kn-project-docs-create-button')).toBeNull();
  });

  it('lets an administrator write in an archived project', async () => {
    TestBed.inject(Auth).me.set({ id: 1, admin: true } as never);
    await open(docsProject({ archived: true, myRoles: [] }));
    http.expectOne(PAGES).flush([...SAMPLE_PAGES]);
    await fixture.whenStable();
    expect(el('kn-project-docs-archived-notice')?.textContent).toContain(
      'common.archivedAdminNotice',
    );
    expect(el('kn-project-docs-create-button')).toBeTruthy();
  });

  it('leaves creating the first page to the empty state', async () => {
    await open(docsProject());
    http.expectOne(PAGES).flush([]);
    await fixture.whenStable();
    expect(el('kn-project-docs-create-button')).toBeNull();
  });

  it('opens the ancestors of the page in the address', async () => {
    await open(docsProject(), '/projects/5/docs/4');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-doc-tree-row-4')?.classList).toContain('row_selected');
  });

  it('keeps the tree docked beside an open page from 1280 px', async () => {
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-project-docs-tree-panel')).toBeTruthy();
    expect(el('kn-project-docs-tree-button')).toBeNull();
  });

  it('puts the tree in a drawer below 1280 px once a page is open', async () => {
    breakpoint.set('desktopSmall');
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-project-docs-tree-panel')).toBeNull();
    expect(el('kn-project-docs-tree-button')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('counts the pages to review on the header button, pressed on the review list', async () => {
    breakpoint.set('desktopSmall');
    const codeLinks = docsProject({ apps: [{ id: 'doc-code-links', active: true }] });
    await open(codeLinks, '/projects/5/docs/reviews');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    http.expectOne('/api/v1/projects/5/docs/reviews').flush([{ pageId: 2 }, { pageId: 3 }]);
    await fixture.whenStable();
    const button = el('kn-project-docs-reviews-link')!;
    expect(el('kn-project-docs-reviews-count')?.textContent?.trim()).toBe('2');
    expect(button.getAttribute('aria-current')).toBe('page');
    expect(button.getAttribute('data-state')).toBe('active');
    // Below 1280 px the review list takes the width, as a page does.
    expect(el('kn-project-docs-tree-panel')).toBeNull();
    expect(el('kn-project-docs-tree-button')).toBeTruthy();
  });

  it('shows no counter without pages to review', async () => {
    await open(docsProject({ apps: [{ id: 'doc-code-links', active: true }] }));
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    http.expectOne('/api/v1/projects/5/docs/reviews').flush([]);
    await fixture.whenStable();
    expect(el('kn-project-docs-reviews-link')).toBeTruthy();
    expect(el('kn-project-docs-reviews-count')).toBeNull();
  });

  it('shows no review button and reads no list without the app', async () => {
    await open(docsProject());
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/docs/reviews');
    expect(el('kn-project-docs-reviews-link')).toBeNull();
  });

  it('opens the first root page when the space opens, in place of its address', async () => {
    await open(docsProject());
    http.expectOne(PAGES).flush([...SAMPLE_PAGES].reverse());
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/projects/5/docs/1');
    expect(el('kn-doc-tree-row-1')?.classList).toContain('row_selected');
  });

  it('places the tree before the page, at the start of the row', async () => {
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    const content = el('kn-project-docs-content')!;
    expect(content.previousElementSibling).toBe(el('kn-project-docs-tree-panel'));
  });

  it('shows the sections of the page after it from 1440 px, and none for one heading', async () => {
    wideScreen();
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    const outline = layoutInjector().get(DocOutlineStore);
    outline.show(2, [{ id: 'kn-md-only', text: 'Only', level: 2 }]);
    await fixture.whenStable();
    expect(el('kn-project-docs-outline-panel')).toBeNull();

    outline.show(2, SECTIONS);
    await fixture.whenStable();
    const panel = el('kn-project-docs-outline-panel')!;
    expect(el('kn-project-docs-content')!.nextElementSibling).toBe(panel);
    expect(el('kn-doc-outline-entry-setup')?.getAttribute('href')).toBe('/projects/5/docs/2#setup');
    expect(el('kn-project-docs-outline-button')).toBeNull();

    outline.clear(2);
    await fixture.whenStable();
    expect(el('kn-project-docs-outline-panel')).toBeNull();
  });

  it('keeps the sections column, empty, for a page without sections and drops it while editing', async () => {
    wideScreen();
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    const body = el('kn-project-docs-content')!.parentElement!;
    expect(body.classList).toContain('body_outline');
    expect(el('kn-project-docs-outline-panel')).toBeNull();

    layoutInjector().get(DocOutlineStore).editing.set(true);
    await fixture.whenStable();
    expect(body.classList).not.toContain('body_outline');
  });

  it('gives the history of a page the whole width, with no sections column', async () => {
    wideScreen();
    await open(docsProject(), '/projects/5/docs/2/history');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    const body = el('kn-project-docs-content')!.parentElement!;
    expect(body.classList).toContain('body_tree');
    expect(body.classList).not.toContain('body_outline');
  });

  it('offers the sections from a header button between 1280 and 1440 px', async () => {
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    layoutInjector().get(DocOutlineStore).show(2, SECTIONS);
    await fixture.whenStable();
    expect(el('kn-project-docs-outline-panel')).toBeNull();
    expect(el('kn-project-docs-tree-panel')).toBeTruthy();
    expect(el('kn-project-docs-outline-button')).toBeTruthy();
  });

  it('offers the sections from a header button below 1280 px', async () => {
    breakpoint.set('desktopSmall');
    await open(docsProject(), '/projects/5/docs/2');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    layoutInjector().get(DocOutlineStore).show(2, SECTIONS);
    await fixture.whenStable();
    expect(el('kn-project-docs-outline-panel')).toBeNull();
    // The menu itself (a Taiga dropdown, needing tui-root) is covered by doc-outline.spec.ts.
    expect(el('kn-project-docs-outline-button')?.textContent).toContain('docs.outline.title');
  });

  it('unfolds the open page on its sub-pages, and leaves it folded when the tree reloads', async () => {
    await open(docsProject(), '/projects/5/docs/3');
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(el('kn-doc-tree-row-4')).toBeTruthy();

    const store = (fixture as unknown as ComponentFixture<unknown>).debugElement
      .query(By.directive(ProjectDocs))
      .injector.get(DocTreeStore);
    store.setExpanded(3, false);
    store.load();
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    await fixture.whenStable();
    expect(store.isExpanded(3)).toBe(false);
  });
});
