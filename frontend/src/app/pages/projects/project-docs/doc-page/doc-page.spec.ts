// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  TUI_BREAKPOINT,
  TuiDialogService,
  TuiNotificationService,
  provideTaiga,
} from '@taiga-ui/core';
import { Observable, Subject, of } from 'rxjs';
import { flushComments } from '../../../../core/comments/testing';
import { DrawioSettings } from '../../../../core/docs/drawio-settings';
import { MermaidRenderer, MERMAID_INVALID } from '../../../../core/docs/mermaid-renderer';
import { flushDocCodeLinks } from '../../../../core/docs/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../../core/events/testing';
import { ProjectContext } from '../../../../core/project/project-context';
import { DocAttachment, DocPage, DocPageNode } from '../../../../model/doc';
import { DocOutlineStore } from '../doc-outline-store';
import { DocReviewsStore } from '../doc-reviews-store';
import { DocTreeStore } from '../doc-tree-store';
import { docNode, docPage, docsProject, provideProjectDocs } from '../testing';
import { DocMermaidDialogData } from './doc-mermaid-dialog/doc-mermaid-dialog';
import { DocPageView } from './doc-page';

@Component({ template: '' })
class Blank {}

const PAGES = '/api/v1/projects/5/docs/pages';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PAGE = `${PAGES}/2`;
const BOB = { id: 3, username: 'bob', firstName: 'Bob', lastName: 'Martin' };

describe('DocPageView', () => {
  let http: HttpTestingController;
  let events: FakeEvents;
  let harness: RouterTestingHarness;
  let answer: unknown;
  const drawioOrigin = signal<string | null>(null);
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> => of(answer));
  const notify = vi.fn(() => of(undefined));
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    harness.routeNativeElement!.querySelector<T>(`[data-testid="${testId}"]`);

  beforeEach(() => {
    drawioOrigin.set(null);
    open.mockClear();
    notify.mockClear();
    events = new FakeEvents();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              live: { changedBy: 'Changed by {{ user }}.' },
              docs: {
                inline: { discardConfirm: 'Your unsaved changes to “{{section}}” will be lost.' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
        DocTreeStore,
        DocReviewsStore,
        DocOutlineStore,
        // No diagram is drawn here: each shows its source, as a source that does not parse.
        { provide: MermaidRenderer, useValue: { render: () => Promise.resolve(MERMAID_INVALID) } },
        {
          provide: DrawioSettings,
          useValue: { origin: drawioOrigin, ensureLoaded: () => undefined },
        },
        { provide: TUI_BREAKPOINT, useValue: signal('desktopLarge') },
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        provideRouter([
          { path: 'docs/:pageId', component: DocPageView },
          { path: '**', component: Blank },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    flushComments(http);
    flushDocCodeLinks(http);
    http.verify();
  });

  async function settle() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    flushDocCodeLinks(http);
  }

  async function openPage(
    page: DocPage,
    roles = ['TEAM_MEMBER'],
    attachments: DocAttachment[] = [],
    writeMode = false,
  ): Promise<DocPageView> {
    TestBed.inject(ProjectContext).project.set(docsProject({ myRoles: roles as never }));
    harness = await RouterTestingHarness.create();
    const url = `/docs/${page.id}${writeMode ? '?mode=edit' : ''}`;
    const view = await harness.navigateByUrl(url, DocPageView);
    http.expectOne(PAGES).flush([docNode(page)]);
    http.expectOne(`${PAGES}/${page.id}`).flush(page);
    await settle();
    http.expectOne(`${PAGES}/${page.id}/attachments`).flush(attachments);
    await settle();
    return view;
  }

  /** Write mode, from read mode if needed, then the whole-page editor. */
  async function openSource() {
    el('kn-doc-page-edit-button')?.click();
    await settle();
    el('kn-doc-page-source-button')!.click();
    await settle();
  }

  async function edit(body: string) {
    await openSource();
    await typeSource(body);
  }

  async function typeSource(body: string) {
    const source = el<HTMLTextAreaElement>('kn-doc-editor-source')!;
    source.value = body;
    source.dispatchEvent(new Event('input'));
    await settle();
  }

  async function save() {
    el('kn-doc-page-save-button')!.click();
    await settle();
  }

  const guide = (patch: Partial<DocPage> = {}) =>
    docPage({ id: 2, title: 'Guide', body: '# Start\n\nRead me.', version: 3, ...patch });

  it('renders the body and offers Edit to a team member', async () => {
    await openPage(guide());
    expect(el('kn-doc-page-title')?.textContent).toContain('Guide');
    expect(el('kn-doc-page-meta')?.textContent).toContain('KAN-D2');
    expect(el('kn-doc-page-body')?.querySelector('h1')?.textContent).toBe('Start');
    expect(el('kn-doc-page-edit-button')).toBeTruthy();
  });

  it('shows the page read only to a stakeholder', async () => {
    await openPage(guide(), ['STAKEHOLDER']);
    expect(el('kn-doc-page-body')).toBeTruthy();
    expect(el('kn-doc-page-edit-button')).toBeNull();
    expect(el('kn-doc-page-history-link')?.getAttribute('href')).toBe('/docs/2/history');
    http.expectOne('/api/v1/projects/5/doc-pages/2/comments').flush([]);
    await settle();
    expect(el('kn-comment-thread-form')).toBeTruthy();
  });

  it('switches to write mode, kept in the URL, and back to read mode', async () => {
    const location = () => TestBed.inject(Router).url;
    await openPage(guide({ body: '# Start\n\nRead me.\n\n## Next\n\nMore.' }));
    expect(el('kn-markdown-section-edit-start')).toBeNull();
    expect(el('kn-doc-page-body')?.querySelector('.kn-md_write')).toBeNull();
    expect(el('kn-doc-page-source-button')).toBeNull();

    el('kn-doc-page-edit-button')!.click();
    await settle();
    expect(location()).toBe('/docs/2?mode=edit');
    expect(el('kn-doc-page-edit-button')).toBeNull();
    expect(document.activeElement).toBe(el('kn-doc-page-done-button'));
    expect(el('kn-doc-page-body')?.querySelector('.kn-md_write')).toBeTruthy();
    expect(el('kn-markdown-section-edit-start')).toBeTruthy();
    expect(el('kn-markdown-section-edit-next')).toBeTruthy();
    const outer = el('kn-doc-page-body')!.querySelector('.kn-md > section')!;
    expect(outer.querySelector(':scope > h1')?.id).toBe('kn-md-start');
    expect(outer.querySelector(':scope > section > h2')?.id).toBe('kn-md-next');

    el('kn-doc-page-done-button')!.click();
    await settle();
    expect(location()).toBe('/docs/2');
    expect(el('kn-markdown-section-edit-start')).toBeNull();
    expect(el('kn-doc-page-body')?.querySelector('.kn-md_write')).toBeNull();
    expect(el('kn-doc-page-body')?.querySelector('h1')?.id).toBe('kn-md-start');
    expect(document.activeElement).toBe(el('kn-doc-page-edit-button'));
  });

  it('stays in write mode after saving the whole page', async () => {
    await openPage(guide(), undefined, [], true);
    expect(el('kn-doc-page-done-button')).toBeTruthy();
    await edit('# Start\n\nNew text.');
    await save();
    http.expectOne({ method: 'PUT', url: PAGE }).flush(guide({ body: '# Start\n\nNew text.' }));
    await settle();
    expect(el('kn-doc-page-done-button')).toBeTruthy();
    expect(el('kn-markdown-section-edit-start')).toBeTruthy();
  });

  it('opens a stakeholder who follows a write mode link in read mode', async () => {
    await openPage(guide(), ['STAKEHOLDER'], [], true);
    expect(el('kn-doc-page-edit-button')).toBeNull();
    expect(el('kn-doc-page-source-button')).toBeNull();
    expect(el('kn-doc-page-done-button')).toBeNull();
    expect(el('kn-markdown-section-edit-start')).toBeNull();
    http.expectOne('/api/v1/projects/5/doc-pages/2/comments').flush([]);
  });

  it('shows an empty page with the way to write it', async () => {
    await openPage(guide({ body: '' }));
    expect(el('kn-doc-page-empty')).toBeTruthy();
    el('kn-doc-page-write-button')!.click();
    await settle();
    expect(el('kn-doc-editor')).toBeTruthy();
  });

  it('shows the not found state for an unknown page, and an error with retry', async () => {
    TestBed.inject(ProjectContext).project.set(docsProject());
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/docs/9');
    http.expectOne(PAGES).flush([]);
    http
      .expectOne(`${PAGES}/9`)
      .flush({ code: 'DOC_PAGE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(el('kn-doc-page-not-found')).toBeTruthy();

    await harness.navigateByUrl('/docs/8');
    http.expectOne(`${PAGES}/8`).flush('', { status: 500, statusText: 'Error' });
    await settle();
    el('kn-doc-page-retry-button')!.click();
    http.expectOne(`${PAGES}/8`).flush(docPage({ id: 8, body: 'Back.' }));
    await settle();
    expect(el('kn-doc-page-body')?.textContent).toContain('Back.');
    http.expectOne(`${PAGES}/8/attachments`).flush([]);
  });

  it('counts a comment draft as an unsaved change and asks before writing the page', async () => {
    const view = await openPage(guide());
    http.expectOne('/api/v1/projects/5/doc-pages/2/comments').flush([]);
    await settle();
    const composer = el<HTMLTextAreaElement>('kn-comment-thread-input')!;
    composer.value = 'Half a thought';
    composer.dispatchEvent(new Event('input'));
    await settle();
    expect(view.hasUnsavedChanges()).toBe(true);
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    el('kn-doc-page-edit-button')!.click();
    await settle();
    expect(open).not.toHaveBeenCalled();
    expect(el<HTMLTextAreaElement>('kn-comment-thread-input')?.value).toBe('Half a thought');
    answer = false;
    el('kn-doc-page-source-button')!.click();
    await settle();
    expect(open).toHaveBeenCalledOnce();
    expect(el('kn-doc-editor')).toBeNull();
    expect(el<HTMLTextAreaElement>('kn-comment-thread-input')?.value).toBe('Half a thought');

    answer = true;
    el('kn-doc-page-source-button')!.click();
    await settle();
    expect(el('kn-doc-editor')).toBeTruthy();
    expect(view.hasUnsavedChanges()).toBe(false);
  });

  it('saves the edits with the version they started from and shows the saved page', async () => {
    const view = await openPage(guide());
    await edit('New text.');
    expect(view.hasUnsavedChanges()).toBe(true);
    await save();
    const request = http.expectOne({ method: 'PUT', url: PAGE });
    expect(request.request.body).toEqual({ title: 'Guide', body: 'New text.', baseVersion: 3 });
    request.flush(guide({ body: 'New text.', version: 4, updatedAt: '2026-11-21T10:00:00Z' }));
    await settle();
    expect(el('kn-doc-editor')).toBeNull();
    expect(el('kn-doc-page-body')?.textContent).toContain('New text.');
    expect(view.hasUnsavedChanges()).toBe(false);
    expect(TestBed.inject(DocTreeStore).find(2)?.updatedAt).toBe('2026-11-21T10:00:00Z');
    expect(notify).toHaveBeenCalled();
  });

  it('refuses an empty title and leaves without a request when nothing changed', async () => {
    await openPage(guide());
    await openSource();
    const title = el<HTMLInputElement>('kn-doc-editor-title')!;
    title.value = '  ';
    title.dispatchEvent(new Event('input'));
    await save();
    expect(el('kn-doc-editor-title-error')?.textContent).toContain('validation.required');

    title.value = 'Guide';
    title.dispatchEvent(new Event('input'));
    await save();
    expect(el('kn-doc-editor')).toBeNull();
  });

  it('overwrites a newer version when the user chooses so', async () => {
    await openPage(guide());
    await edit('Mine.');
    answer = 'overwrite';
    await save();
    http
      .expectOne({ method: 'PUT', url: PAGE })
      .flush(
        { code: 'DOC_PAGE_CONFLICT', currentVersion: 5 },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    expect(open).toHaveBeenCalledOnce();
    const retry = http.expectOne({ method: 'PUT', url: PAGE });
    expect(retry.request.body.baseVersion).toBe(5);
    retry.flush(guide({ body: 'Mine.', version: 6 }));
    await settle();
    expect(el('kn-doc-page-body')?.textContent).toContain('Mine.');
  });

  describe('one diagram', () => {
    const BODY = `${PAGE}/body`;
    const withDiagram = (patch: Partial<DocPage> = {}) =>
      guide({ body: 'Before.\n\n```mermaid\ngraph TD\n```\n\nAfter.', ...patch });

    it('saves the edited source of a mermaid diagram as a fragment of the body', async () => {
      await openPage(withDiagram(), undefined, [], true);
      await pause(0);
      await settle();
      answer = true;
      el('kn-markdown-diagram-edit-0')!.click();
      await settle();
      const data = (open.mock.calls[0][1] as { data: DocMermaidDialogData }).data;
      expect(data.source).toBe('graph TD');

      let saved = false;
      data.save('graph LR').subscribe(() => (saved = true));
      const request = http.expectOne({ method: 'PATCH', url: BODY });
      expect(request.request.body).toEqual({
        baseVersion: 3,
        original: '```mermaid\ngraph TD\n```',
        replacement: '```mermaid\ngraph LR\n```',
      });
      request.flush(withDiagram({ version: 4, updatedAt: '2026-12-02T10:00:00Z' }));
      await settle();
      expect(saved).toBe(true);
      expect(TestBed.inject(DocTreeStore).find(2)?.updatedAt).toBe('2026-12-02T10:00:00Z');
    });

    it('offers no diagram edit to a stakeholder', async () => {
      await openPage(withDiagram(), ['STAKEHOLDER'], [], true);
      expect(el('kn-markdown-diagram-edit-0')).toBeNull();
      http.expectOne('/api/v1/projects/5/doc-pages/2/comments').flush([]);
    });

    it('opens a draw.io diagram of the page in draw.io while draw.io is on', async () => {
      const drawing = plan({
        kind: 'DRAWIO',
        name: 'plan.drawio.svg',
        contentType: 'image/svg+xml',
      });
      await openPage(guide({ body: '![Plan](attachment:7)' }), ['TEAM_MEMBER'], [drawing], true);
      expect(el('kn-markdown-drawing-edit-7')).toBeNull();

      TestBed.inject(ProjectContext).project.set(
        docsProject({ apps: [{ id: 'doc-diagrams', active: true }] as never }),
      );
      drawioOrigin.set('https://draw.example.test');
      await settle();
      answer = { ...drawing, size: 2 };
      el('kn-markdown-drawing-edit-7')!.click();
      await settle();
      expect(open.mock.calls[0][1]).toMatchObject({
        data: { pageId: 2, attachment: drawing, name: 'plan.drawio.svg' },
      });
    });
  });

  describe('sections in place', () => {
    const SECTIONS = `${PAGE}/sections`;
    const BODY = `${PAGE}/body`;
    const sections = (setup = '## Setup\n\nRun it.\n\n', usage = '## Usage\n\nUse it.') => [
      { heading: 'Setup', level: 2, anchor: 'setup', text: setup },
      { heading: 'Usage', level: 2, anchor: 'usage', text: usage },
    ];
    const long = (patch: Partial<DocPage> = {}) =>
      guide({ body: '## Setup\n\nRun it.\n\n## Usage\n\nUse it.', ...patch });
    const editor = (key: string) => el(`kn-doc-section-editor-${key}`);
    const sourceOf = (key: string) =>
      editor(key)!.querySelector<HTMLTextAreaElement>('[data-testid="kn-doc-editor-source"]')!;
    const block = (anchor: string) =>
      el('kn-doc-page-body')!.querySelector(`#kn-md-${anchor}`)!.parentElement!;

    async function openEditor(anchor: string, list = sections()) {
      el(`kn-markdown-section-edit-${anchor}`)!.click();
      http.expectOne({ method: 'GET', url: SECTIONS }).flush(list);
      await settle();
    }

    async function type(key: string, body: string) {
      const source = sourceOf(key);
      source.value = body;
      source.dispatchEvent(new Event('input'));
      await settle();
    }

    async function saveSection(key: string) {
      editor(key)!.querySelector<HTMLElement>('[data-testid="kn-doc-section-save"]')!.click();
      await settle();
    }

    const conflict = (version: number) =>
      [
        { code: 'DOC_PAGE_CONFLICT', currentVersion: version },
        { status: 409, statusText: 'Conflict' },
      ] as const;

    it('opens the section at its place, the rest of the page as it reads, and saves only it', async () => {
      await openPage(long(), undefined, [], true);
      await openEditor('setup');
      expect(block('setup').contains(editor('setup'))).toBe(true);
      expect(getComputedStyle(el('kn-doc-page-body')!.querySelector('#kn-md-setup')!).display).toBe(
        'none',
      );
      expect(el('kn-markdown-section-edit-usage')).toBeTruthy();
      expect(el('kn-doc-editor-title')).toBeNull();
      expect(el('kn-doc-page-done-button')).toBeTruthy();
      expect(sourceOf('setup').value).toBe('## Setup\n\nRun it.');

      await type('setup', '## Setup\n\nRun it twice.');
      await saveSection('setup');
      const request = http.expectOne({ method: 'PATCH', url: BODY });
      expect(request.request.body).toEqual({
        baseVersion: 3,
        original: '## Setup\n\nRun it.\n\n',
        replacement: '## Setup\n\nRun it twice.\n\n',
      });
      request.flush(long({ body: '## Setup\n\nRun it twice.\n\n## Usage\n\nUse it.', version: 4 }));
      await settle();
      await pause(0);
      expect(editor('setup')).toBeNull();
      expect(el('kn-doc-page-body')?.textContent).toContain('Run it twice.');
      expect(document.activeElement?.getAttribute('data-testid')).toBe(
        'kn-markdown-section-edit-setup',
      );
    });

    it('keeps several sections open, each saved alone, the others keeping their text', async () => {
      const view = await openPage(long(), undefined, [], true);
      await openEditor('setup');
      await openEditor('usage');
      await type('usage', '## Usage\n\nUse it well.');
      sourceOf('usage').focus();
      sourceOf('usage').setSelectionRange(5, 5);
      await type('setup', '## Setup\n\nRun it twice.');
      expect(view.hasUnsavedChanges()).toBe(true);

      await saveSection('setup');
      http
        .expectOne({ method: 'PATCH', url: BODY })
        .flush(long({ body: '## Setup\n\nRun it twice.\n\n## Usage\n\nUse it.', version: 4 }));
      await settle();
      expect(editor('setup')).toBeNull();
      expect(sourceOf('usage').value).toBe('## Usage\n\nUse it well.');

      // Read at version 3, saved at 4 by the other section: the server takes the stale base.
      await saveSection('usage');
      const second = http.expectOne({ method: 'PATCH', url: BODY });
      expect(second.request.body).toEqual({
        baseVersion: 3,
        original: '## Usage\n\nUse it.',
        replacement: '## Usage\n\nUse it well.',
      });
      second.flush(long({ version: 5 }));
      await settle();
      expect(editor('usage')).toBeNull();
      expect(view.hasUnsavedChanges()).toBe(false);
    });

    it('keeps a section open, its text and caret, when a colleague changes the page', async () => {
      await openPage(long(), undefined, [], true);
      await openEditor('usage');
      await type('usage', '## Usage\n\nMine.');
      const source = sourceOf('usage');
      source.focus();
      source.setSelectionRange(4, 4);

      const node = docNode({ id: 2, title: 'Guide', updatedAt: '2026-11-22T10:00:00Z' });
      events.emit(kanopEvent('docPage.updated', { projectId: 5, id: 2, item: node, actorId: 3 }));
      await settle();
      http.expectOne(PAGE).flush(
        long({
          body: '## Setup\n\nTheirs.\n\n## Usage\n\nUse it.',
          version: 4,
          updatedAt: node.updatedAt,
        }),
      );
      await settle();
      expect(el('kn-doc-page-body')?.textContent).toContain('Theirs.');
      expect(sourceOf('usage')).toBe(source);
      expect(source.value).toBe('## Usage\n\nMine.');
      expect(document.activeElement).toBe(source);
      expect(source.selectionStart).toBe(4);
    });

    it('blocks the pencil of a section around or inside an open one', async () => {
      const body = '## Setup\n\nRun it.\n\n### Linux\n\nThe package.\n\n## Usage\n\nUse it.';
      await openPage(guide({ body }), undefined, [], true);
      const list = [
        {
          heading: 'Setup',
          level: 2,
          anchor: 'setup',
          text: '## Setup\n\nRun it.\n\n### Linux\n\nThe package.\n\n',
        },
        { heading: 'Linux', level: 3, anchor: 'linux', text: '### Linux\n\nThe package.\n\n' },
        { heading: 'Usage', level: 2, anchor: 'usage', text: '## Usage\n\nUse it.' },
      ];
      await openEditor('linux', list);
      const setup = el('kn-markdown-section-edit-setup')!;
      expect(setup.getAttribute('aria-disabled')).toBe('true');
      expect(el('kn-markdown-section-edit-usage')!.getAttribute('aria-disabled')).toBeNull();
      setup.click();
      await settle();
      http.expectNone({ method: 'GET', url: SECTIONS });
      expect(editor('setup')).toBeNull();
    });

    it('opens the conflict for the section saved only, the other staying open', async () => {
      await openPage(long(), undefined, [], true);
      await openEditor('setup');
      await openEditor('usage');
      await type('setup', '## Setup\n\nMine.');
      await type('usage', '## Usage\n\nAlso mine.');
      answer = 'reload';
      await saveSection('setup');
      http.expectOne({ method: 'PATCH', url: BODY }).flush(...conflict(5));
      expect(open.mock.calls.at(-1)![1]).toMatchObject({
        data: { section: true, currentVersion: 5 },
      });
      http.expectOne({ method: 'GET', url: SECTIONS }).flush(sections('## Setup\n\nTheirs.\n\n'));
      http.expectOne({ method: 'GET', url: PAGE }).flush(long({ version: 5 }));
      await settle();
      expect(sourceOf('setup').value).toBe('## Setup\n\nTheirs.');
      expect(sourceOf('usage').value).toBe('## Usage\n\nAlso mine.');
    });

    it('overwrites the section as it is now when the user chooses so', async () => {
      await openPage(long(), undefined, [], true);
      await openEditor('setup');
      await type('setup', '## Setup\n\nMine.');
      answer = 'overwrite';
      await saveSection('setup');
      http.expectOne({ method: 'PATCH', url: BODY }).flush(...conflict(5));
      http
        .expectOne({ method: 'GET', url: SECTIONS })
        .flush(sections('## Setup\n\nRun it, theirs.\n\n'));
      await settle();
      const retry = http.expectOne({ method: 'PATCH', url: BODY });
      expect(retry.request.body).toEqual({
        baseVersion: 5,
        original: '## Setup\n\nRun it, theirs.\n\n',
        replacement: '## Setup\n\nMine.\n\n',
      });
      retry.flush(long({ body: '## Setup\n\nMine.\n\n## Usage\n\nUse it.', version: 6 }));
      await settle();
      expect(editor('setup')).toBeNull();
      expect(el('kn-doc-page-body')?.textContent).toContain('Mine.');
    });

    it('edits the heading titled Intro, not the text before the first heading', async () => {
      await openPage(guide({ body: 'Before.\n\n## Intro\n\nInside.' }), undefined, [], true);
      el('kn-markdown-section-edit-intro')!.click();
      http.expectOne({ method: 'GET', url: SECTIONS }).flush([
        { heading: '', level: 0, anchor: 'intro', text: 'Before.\n\n' },
        { heading: 'Intro', level: 2, anchor: 'intro', text: '## Intro\n\nInside.' },
      ]);
      await settle();
      expect(editor('intro')!.textContent).toContain('docs.inline.editingSection');
      expect(sourceOf('intro').value).toBe('## Intro\n\nInside.');
    });

    it('edits the text before the first heading, overwriting it as it is now on a conflict', async () => {
      const intro = (text: string) => [
        { heading: '', level: 0, anchor: 'intro', text },
        { heading: 'Usage', level: 2, anchor: 'usage', text: '## Usage\n\nUse it.' },
      ];
      await openPage(guide({ body: 'TODO.\n\n## Usage\n\nUse it.' }), undefined, [], true);
      el('kn-markdown-intro-edit')!.click();
      http.expectOne({ method: 'GET', url: SECTIONS }).flush(intro('TODO.\n\n'));
      await settle();
      expect(editor('intro')!.textContent).toContain('docs.inline.editingIntro');
      expect(sourceOf('intro').value).toBe('TODO.');
      await type('intro', 'Mine.');
      answer = 'overwrite';
      await saveSection('intro');
      http.expectOne({ method: 'PATCH', url: BODY }).flush(...conflict(5));
      http.expectOne({ method: 'GET', url: SECTIONS }).flush(intro('Theirs.\n\n'));
      await settle();
      const request = http.expectOne({ method: 'PATCH', url: BODY });
      expect(request.request.body).toEqual({
        baseVersion: 5,
        original: 'Theirs.\n\n## Usage\n',
        replacement: 'Mine.\n\n## Usage\n',
      });
      request.flush(guide({ body: 'Mine.\n\n## Usage\n\nUse it.', version: 6 }));
      await settle();
      await pause(0);
      expect(editor('intro')).toBeNull();
      expect(document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid')).toBe(
        'kn-markdown-intro-edit',
      );
    });

    it('edits a page without any heading as one section', async () => {
      await openPage(guide({ body: 'Only text.' }), undefined, [], true);
      el('kn-markdown-intro-edit')!.click();
      http
        .expectOne({ method: 'GET', url: SECTIONS })
        .flush([{ heading: '', level: 0, anchor: 'intro', text: 'Only text.' }]);
      await settle();
      expect(sourceOf('intro').value).toBe('Only text.');
    });

    it('offers no section edit to a stakeholder', async () => {
      await openPage(guide({ body: 'Before.\n\n## Setup' }), ['STAKEHOLDER'], [], true);
      expect(el('kn-markdown-section-edit-setup')).toBeNull();
      expect(el('kn-markdown-intro-edit')).toBeNull();
      http.expectOne('/api/v1/projects/5/doc-pages/2/comments').flush([]);
    });

    it('tells when the section is no longer on the page', async () => {
      await openPage(long(), undefined, [], true);
      await openEditor('setup', sections().slice(1));
      expect(editor('setup')).toBeNull();
      expect(notify).toHaveBeenCalledWith('docs.page.sectionGone', expect.anything());
    });

    it('opens no section of a page left while its sections were read', async () => {
      await openPage(long(), undefined, [], true);
      el('kn-markdown-section-edit-setup')!.click();
      const pending = http.expectOne({ method: 'GET', url: SECTIONS });
      await harness.navigateByUrl('/docs/7');
      http.expectOne(`${PAGES}/7`).flush(long({ id: 7 }));
      await settle();
      http.expectOne(`${PAGES}/7/attachments`).flush([]);
      pending.flush(sections());
      await settle();
      expect(editor('setup')).toBeNull();
    });

    it('asks before closing a changed section, and closes an unchanged one at once', async () => {
      await openPage(long(), undefined, [], true);
      await openEditor('setup');
      editor('setup')!.querySelector<HTMLElement>('[data-testid="kn-doc-section-cancel"]')!.click();
      await settle();
      expect(open).not.toHaveBeenCalled();
      expect(editor('setup')).toBeNull();

      await openEditor('setup');
      await type('setup', '## Setup\n\nMine.');
      answer = false;
      editor('setup')!.querySelector<HTMLElement>('[data-testid="kn-doc-section-cancel"]')!.click();
      await settle();
      expect(open).toHaveBeenCalledOnce();
      // Several editors may be open: the question names the section.
      expect(open.mock.calls[0][1]).toMatchObject({
        data: expect.objectContaining({ content: 'Your unsaved changes to “Setup” will be lost.' }),
      });
      expect(editor('setup')).toBeTruthy();
    });

    describe('Done and leaving with sections open', () => {
      async function twoChanged() {
        const view = await openPage(long(), undefined, [], true);
        await openEditor('setup');
        await openEditor('usage');
        await type('setup', '## Setup\n\nMine.');
        await type('usage', '## Usage\n\nAlso mine.');
        return view;
      }

      it('stays when the writer closes the question', async () => {
        await twoChanged();
        answer = undefined;
        el('kn-doc-page-done-button')!.click();
        await settle();
        expect(open.mock.calls.at(-1)![1]).toMatchObject({
          data: { sections: ['Setup', 'Usage'] },
        });
        expect(TestBed.inject(Router).url).toBe('/docs/2?mode=edit');
        expect(editor('setup')).toBeTruthy();
      });

      it('drops them all and goes to read mode', async () => {
        await twoChanged();
        answer = 'discard';
        el('kn-doc-page-done-button')!.click();
        await settle();
        expect(TestBed.inject(Router).url).toBe('/docs/2');
        expect(editor('setup')).toBeNull();
      });

      it('saves them all one after the other, then goes to read mode', async () => {
        await twoChanged();
        answer = 'save';
        el('kn-doc-page-done-button')!.click();
        await settle();
        http
          .expectOne({ method: 'PATCH', url: BODY })
          .flush(long({ body: '## Setup\n\nMine.\n\n## Usage\n\nUse it.', version: 4 }));
        await settle();
        const usage = http.expectOne({ method: 'PATCH', url: BODY });
        expect(usage.request.body).toMatchObject({ original: '## Usage\n\nUse it.' });
        usage.flush(long({ version: 5 }));
        await settle();
        expect(TestBed.inject(Router).url).toBe('/docs/2');
      });

      it('stays in write mode when one of them cannot be saved', async () => {
        await twoChanged();
        answer = 'save';
        el('kn-doc-page-done-button')!.click();
        await settle();
        http
          .expectOne({ method: 'PATCH', url: BODY })
          .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Error' });
        await settle();
        http.expectNone({ method: 'PATCH', url: BODY });
        expect(TestBed.inject(Router).url).toBe('/docs/2?mode=edit');
        expect(editor('setup')).toBeTruthy();
        expect(editor('usage')).toBeTruthy();
      });

      it('asks the same when write mode goes another way than Done, such as Back', async () => {
        await twoChanged();
        answer = undefined;
        await harness.navigateByUrl('/docs/2');
        await settle();
        expect(open.mock.calls.at(-1)![1]).toMatchObject({
          data: { sections: ['Setup', 'Usage'] },
        });
        expect(TestBed.inject(Router).url).toBe('/docs/2?mode=edit');
        expect(editor('setup')).toBeTruthy();

        answer = 'discard';
        await harness.navigateByUrl('/docs/2');
        await settle();
        expect(TestBed.inject(Router).url).toBe('/docs/2');
        expect(editor('setup')).toBeNull();
      });

      it('asks once when Back comes while the question is open, and replaces the entry after', async () => {
        await twoChanged();
        const pending = new Subject<unknown>();
        open.mockReturnValueOnce(pending);
        el('kn-doc-page-done-button')!.click();
        await settle();
        await harness.navigateByUrl('/docs/2');
        await settle();
        expect(open).toHaveBeenCalledOnce();
        expect(TestBed.inject(Router).url).toBe('/docs/2?mode=edit');

        pending.next('discard');
        pending.complete();
        await settle();
        expect(open).toHaveBeenCalledOnce();
        expect(TestBed.inject(Router).url).toBe('/docs/2');
        expect(editor('setup')).toBeNull();
      });

      it('opens no section read while Done closed the section editors', async () => {
        await openPage(long(), undefined, [], true);
        el('kn-markdown-section-edit-setup')!.click();
        const pending = http.expectOne({ method: 'GET', url: SECTIONS });
        el('kn-doc-page-done-button')!.click();
        await settle();
        pending.flush(sections());
        await settle();
        await harness.navigateByUrl('/docs/2?mode=edit');
        await settle();
        expect(editor('setup')).toBeNull();
      });

      it('asks the same before leaving the page', async () => {
        const view = await twoChanged();
        answer = undefined;
        let left: boolean | undefined;
        view.confirmLeave().subscribe((value) => (left = value));
        expect(left).toBe(false);
        answer = 'discard';
        view.confirmLeave().subscribe((value) => (left = value));
        expect(left).toBe(true);
      });
    });
  });

  describe('a new section', () => {
    const SECTIONS = `${PAGE}/sections`;
    const sections = (setup = '## Setup\n\nRun it.\n\n') => [
      { heading: 'Setup', level: 2, anchor: 'setup', text: setup },
      { heading: 'Usage', level: 2, anchor: 'usage', text: '## Usage\n\nUse it.' },
    ];
    const long = (patch: Partial<DocPage> = {}) =>
      guide({ body: '## Setup\n\nRun it.\n\n## Usage\n\nUse it.', ...patch });
    const added = (patch: Partial<DocPage> = {}) =>
      long({
        body: '## Setup\n\nRun it.\n\n## Upgrade\n\nRun the script.\n\n## Usage\n\nUse it.',
        version: 4,
        ...patch,
      });
    const upgrade = { heading: 'Upgrade', level: 2, text: 'Run the script.' };

    async function fill(testId: string, value: string) {
      const field = el<HTMLInputElement | HTMLTextAreaElement>(testId)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      await settle();
    }

    async function write() {
      await fill('kn-doc-section-add-heading', upgrade.heading);
      await fill('kn-doc-editor-source', upgrade.text);
      el('kn-doc-section-add-save')!.click();
      await settle();
    }

    /** Opens the editor after Setup: a double click reads the section once. */
    async function addAfterSetup(setup?: string) {
      el('kn-markdown-section-add-setup')!.click();
      el('kn-markdown-section-add-setup')!.click();
      http.expectOne({ method: 'GET', url: SECTIONS }).flush(sections(setup));
      await settle();
    }

    it('writes the section in place after the one it follows, as read when it opened', async () => {
      await openPage(long(), undefined, [], true);
      await addAfterSetup();
      const editor = el('kn-doc-section-add-setup')!;
      const setup = el('kn-doc-page-body')!.querySelector('#kn-md-setup')!.parentElement!;
      expect(setup.nextElementSibling).toBe(editor);
      expect(el('kn-doc-section-add-level-2')!.getAttribute('aria-pressed')).toBe('true');
      expect(el('kn-markdown-section-edit-setup')).toBeTruthy();

      await write();
      const request = http.expectOne({ method: 'POST', url: SECTIONS });
      expect(request.request.body).toEqual({
        baseVersion: 3,
        after: '## Setup\n\nRun it.\n\n',
        ...upgrade,
      });
      request.flush(added());
      await settle();
      expect(el('kn-doc-section-add-setup')).toBeNull();
      expect(el('kn-doc-page-body')?.textContent).toContain('Run the script.');
      expect(notify).toHaveBeenCalledWith('docs.page.sectionAdded', expect.anything());
      await pause(0);
      await settle();
      expect(document.activeElement?.getAttribute('data-testid')).toBe(
        'kn-markdown-section-edit-upgrade',
      );
    });

    it('adds at the end of the page without an anchor, the end button standing aside', async () => {
      await openPage(long(), undefined, [], true);
      el('kn-markdown-section-add-end')!.click();
      await settle();
      expect(el('kn-doc-section-add-end')).toBeTruthy();
      expect(el('kn-markdown-section-add-end')).toBeNull();
      await write();
      const request = http.expectOne({ method: 'POST', url: SECTIONS });
      expect(request.request.body).toMatchObject({ baseVersion: 3, after: '' });
      request.flush(added());
      await settle();
      expect(el('kn-doc-section-add-end')).toBeNull();
    });

    it('offers no add button in read mode', async () => {
      await openPage(long());
      expect(el('kn-markdown-section-add-setup')).toBeNull();
      expect(el('kn-markdown-section-add-end')).toBeNull();
      http.expectOne('/api/v1/projects/5/doc-pages/2/comments').flush([]);
    });

    it('keeps the section on an error, saying so', async () => {
      await openPage(long(), undefined, [], true);
      await addAfterSetup();
      await write();
      http
        .expectOne({ method: 'POST', url: SECTIONS })
        .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Error' });
      await settle();
      expect(el('kn-doc-section-add-failure')).toBeTruthy();
      expect(el<HTMLInputElement>('kn-doc-section-add-heading')!.value).toBe('Upgrade');
    });

    it('adds anyway after the section as it is now when the user chooses so', async () => {
      await openPage(long(), undefined, [], true);
      await addAfterSetup();
      answer = 'overwrite';
      await write();
      http
        .expectOne({ method: 'POST', url: SECTIONS })
        .flush(
          { code: 'DOC_PAGE_CONFLICT', currentVersion: 5 },
          { status: 409, statusText: 'Conflict' },
        );
      expect(open.mock.calls.at(-1)![1]).toMatchObject({
        data: { insert: true, currentVersion: 5 },
      });
      http
        .expectOne({ method: 'GET', url: SECTIONS })
        .flush(sections('## Setup\n\nRun it, theirs.\n\n'));
      const retry = http.expectOne({ method: 'POST', url: SECTIONS });
      expect(retry.request.body).toEqual({
        baseVersion: 5,
        after: '## Setup\n\nRun it, theirs.\n\n',
        ...upgrade,
      });
      retry.flush(added({ version: 6 }));
      await settle();
      expect(el('kn-doc-section-add-setup')).toBeNull();
    });

    it('drops the new section for the saved page, or copies it first', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      await openPage(long(), undefined, [], true);
      await addAfterSetup();
      answer = 'copy';
      await write();
      http
        .expectOne({ method: 'POST', url: SECTIONS })
        .flush(
          { code: 'DOC_PAGE_CONFLICT', currentVersion: 5 },
          { status: 409, statusText: 'Conflict' },
        );
      http
        .expectOne({ method: 'GET', url: PAGE })
        .flush(long({ body: '## Setup\n\nTheirs.\n\n## Usage\n\nUse it.', version: 5 }));
      await settle();
      expect(el('kn-doc-section-add-setup')).toBeNull();
      expect(writeText).toHaveBeenCalledWith('## Upgrade\n\nRun the script.');
      expect(el('kn-doc-page-body')?.textContent).toContain('Theirs.');
    });
  });

  it('reloads the saved version into the editor, or copies the edits first', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openPage(guide());
    await edit('Mine.');
    answer = 'copy';
    await save();
    http
      .expectOne({ method: 'PUT', url: PAGE })
      .flush(
        { code: 'DOC_PAGE_CONFLICT', currentVersion: 4 },
        { status: 409, statusText: 'Conflict' },
      );
    http.expectOne({ method: 'GET', url: PAGE }).flush(guide({ body: 'Theirs.', version: 4 }));
    await settle();
    expect(writeText).toHaveBeenCalledWith('Mine.');
    expect(el<HTMLTextAreaElement>('kn-doc-editor-source')?.value).toBe('Theirs.');
  });

  it('tells who saved the page being edited, keeps the edits and reloads on demand', async () => {
    const view = await openPage(guide());
    await edit('Mine.');
    const node: DocPageNode = docNode({ id: 2, title: 'Guide', updatedAt: '2026-11-22T10:00:00Z' });
    events.emit(kanopEvent('docPage.updated', { projectId: 5, id: 2, item: node, actorId: 3 }));
    http.expectOne('/api/v1/projects/5/members').flush([{ user: BOB, roles: ['TEAM_MEMBER'] }]);
    await settle();
    expect(el('kn-doc-page-remote-change-text')?.textContent).toContain('Bob Martin');
    expect(el<HTMLTextAreaElement>('kn-doc-editor-source')?.value).toBe('Mine.');
    expect(view.hasUnsavedChanges()).toBe(true);

    el('kn-doc-page-remote-change-reload')!.click();
    http.expectOne(PAGE).flush(guide({ body: 'Theirs.', version: 4, updatedAt: node.updatedAt }));
    await settle();
    expect(el<HTMLTextAreaElement>('kn-doc-editor-source')?.value).toBe('Theirs.');
    expect(el('kn-doc-page-remote-change')).toBeNull();
  });

  it('reads the page again when someone else saves it while it is read', async () => {
    await openPage(guide());
    const node = docNode({ id: 2, title: 'Guide 2', updatedAt: '2026-11-22T10:00:00Z' });
    events.emit(kanopEvent('docPage.updated', { projectId: 5, id: 2, item: node, actorId: 3 }));
    await settle();
    http
      .expectOne(PAGE)
      .flush(guide({ title: 'Guide 2', body: 'Theirs.', updatedAt: node.updatedAt }));
    await settle();
    expect(el('kn-doc-page-title')?.textContent).toContain('Guide 2');
    expect(el('kn-doc-page-body')?.textContent).toContain('Theirs.');
  });

  it('shows the not found state when the page is deleted elsewhere', async () => {
    await openPage(guide());
    events.emit(kanopEvent('docPage.deleted', { projectId: 5, id: 2, actorId: null }));
    await settle();
    expect(el('kn-doc-page-not-found')).toBeTruthy();
    expect(notify).toHaveBeenCalled();
  });

  it('resolves the references typed in the editor, and stops asking a server without it', async () => {
    await openPage(guide());
    await edit('See KAN-12.');
    await pause(650);
    const resolve = http.expectOne(`/api/v1/projects/5/docs/references/resolve`);
    expect(resolve.request.body).toEqual({ references: ['KAN-12'] });
    resolve.flush([
      { reference: 'KAN-12', type: 'STORY', id: 7, projectId: 5, name: 'Login', state: 'TODO' },
    ]);
    await pause(200);
    await settle();
    const link = el('kn-doc-editor-preview')?.querySelector('a.kn-md-ref');
    expect(link?.textContent).toBe('KAN-12');

    await typeSource('See KAN-12 and KAN-13.');
    await pause(650);
    http
      .expectOne(`/api/v1/projects/5/docs/references/resolve`)
      .flush('', { status: 404, statusText: 'Not Found' });
    await typeSource('See KAN-14.');
    await pause(650);
    http.expectNone(`/api/v1/projects/5/docs/references/resolve`);
  });
  const plan = (patch: Partial<DocAttachment> = {}): DocAttachment => ({
    id: 7,
    pageId: 2,
    kind: 'IMAGE',
    name: 'plan.png',
    contentType: 'image/png',
    size: 100,
    updatedAt: '2026-11-24T10:00:00Z',
    updatedBy: null,
    contentUrl: '/api/v1/projects/5/docs/attachments/7/content?v=abc',
    ...patch,
  });

  it('shows the attached images of the body from their listed address, others as their label', async () => {
    await openPage(guide({ body: '![Plan](attachment:7) ![Other](attachment:9)' }), undefined, [
      plan(),
    ]);
    const images = el('kn-doc-page-body')!.querySelectorAll('img');
    expect(images[0].getAttribute('src')).toBe(
      './api/v1/projects/5/docs/attachments/7/content?v=abc',
    );
    expect(images).toHaveLength(1);
    expect(el('kn-doc-page-body')?.querySelectorAll('.kn-md-image-missing')).toHaveLength(1);
    expect(el('kn-doc-attachments')).toBeTruthy();
  });

  it('inserts an attachment at the cursor of the editor and previews it', async () => {
    await openPage(guide({ body: 'Intro' }), undefined, [plan()]);
    await openSource();
    const source = el<HTMLTextAreaElement>('kn-doc-editor-source')!;
    source.setSelectionRange(5, 5);
    el('kn-doc-attachment-insert-button')!.click();
    await settle();
    expect(source.value).toContain('Intro');
    expect(source.value).toContain('![plan.png](attachment:7)');
    await pause(200);
    await settle();
    expect(el('kn-doc-editor-preview')!.querySelector('img')?.getAttribute('alt')).toBe('plan.png');
  });
});
