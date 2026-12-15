// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { instanceKey } from '../../../core/instance-key';
import { ProjectContext } from '../../../core/project/project-context';
import { DOC_EXPANDED_STORAGE_KEY, DocTreeStore } from './doc-tree-store';
import { docNode, docsProject, provideProjectDocs, SAMPLE_PAGES } from './testing';

describe('DocTreeStore', () => {
  let http: HttpTestingController;
  let events: FakeEvents;
  let store: DocTreeStore;
  const key = (projectId: number) => instanceKey(`${DOC_EXPANDED_STORAGE_KEY}-${projectId}`);

  function create(): void {
    store = TestBed.inject(DocTreeStore);
    TestBed.tick();
  }

  beforeEach(() => {
    localStorage.clear();
    events = new FakeEvents();
    TestBed.configureTestingModule({
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeEvents(events),
        DocTreeStore,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).project.set(docsProject());
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('loads the pages of the project and builds the tree', () => {
    create();
    expect(store.loading()).toBe(true);
    http.expectOne('/api/v1/projects/5/docs/pages').flush(SAMPLE_PAGES);
    expect(store.loading()).toBe(false);
    expect(store.tree().map((node) => node.page.title)).toEqual(['Guide', 'Notes']);
  });

  it('reports a failed load and loads again on retry', () => {
    create();
    http
      .expectOne('/api/v1/projects/5/docs/pages')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    expect(store.failed()).toBe(true);
    store.load();
    http.expectOne('/api/v1/projects/5/docs/pages').flush([]);
    expect(store.failed()).toBe(false);
  });

  it('follows the page events of the project', () => {
    create();
    http.expectOne('/api/v1/projects/5/docs/pages').flush(SAMPLE_PAGES);
    events.emit(
      kanopEvent('docPage.created', { projectId: 5, id: 6, item: docNode({ id: 6, rank: 3 }) }),
    );
    events.emit(
      kanopEvent('docPage.moved', {
        projectId: 5,
        id: 5,
        item: docNode({ id: 5, title: 'Notes', parentId: 1, rank: 3 }),
      }),
    );
    events.emit(kanopEvent('docPage.created', { projectId: 7, id: 8, item: docNode({ id: 8 }) }));
    expect(store.tree().map((node) => node.page.id)).toEqual([1, 6]);
    expect(store.tree()[0].children.map((node) => node.page.id)).toEqual([2, 3, 5]);

    events.emit(kanopEvent('docPage.deleted', { projectId: 5, id: 3 }));
    expect(store.pages().map((page) => page.id)).toEqual([1, 2, 5, 6]);

    events.emit(kanopEvent('reset'));
    http.expectOne('/api/v1/projects/5/docs/pages').flush([]);
    expect(store.pages()).toEqual([]);
  });

  it('remembers the open pages per project and reveals the ancestors of a page', () => {
    localStorage.setItem(key(5), JSON.stringify([5, 'x']));
    create();
    http.expectOne('/api/v1/projects/5/docs/pages').flush(SAMPLE_PAGES);
    expect([...store.expanded()]).toEqual([5]);

    store.reveal(4);
    expect(store.isExpanded(1)).toBe(true);
    expect(store.isExpanded(3)).toBe(true);
    store.setExpanded(5, false);
    expect(JSON.parse(localStorage.getItem(key(5))!).sort()).toEqual([1, 3]);

    store.reveal(1);
    expect([...store.expanded()].sort()).toEqual([1, 3]);
    store.setExpanded(1, false);
    store.reveal(1);
    expect(store.isExpanded(1)).toBe(true);
    store.reveal(5);
    expect(store.isExpanded(5)).toBe(false);

    TestBed.inject(ProjectContext).project.set(docsProject({ id: 7 }));
    TestBed.tick();
    http.expectOne('/api/v1/projects/7/docs/pages').flush([]);
    expect(store.expanded().size).toBe(0);
  });

  it('removes a page with its sub-pages and moves a page at once', () => {
    create();
    http.expectOne('/api/v1/projects/5/docs/pages').flush(SAMPLE_PAGES);
    store.move(5, { parentId: 3, rank: 1 });
    expect(store.find(5)).toMatchObject({ parentId: 3, rank: 1 });
    expect(store.find(4)?.rank).toBe(2);
    store.remove(1);
    expect(store.pages()).toEqual([]);
  });
});
