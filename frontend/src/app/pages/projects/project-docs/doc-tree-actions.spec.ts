// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { provideFakeEvents } from '../../../core/events/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { DocTreeActions, brief } from './doc-tree-actions';
import { DocTreeStore } from './doc-tree-store';
import { docPage, docsProject, provideProjectDocs, SAMPLE_PAGES } from './testing';

describe('DocTreeActions', () => {
  let http: HttpTestingController;
  let store: DocTreeStore;
  let actions: DocTreeActions;
  let answer: unknown;
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> => of(answer));
  const notify = vi.fn(() => of(undefined));
  const page = (id: number) => SAMPLE_PAGES.find((item) => item.id === id)!;
  const PAGES = '/api/v1/projects/5/docs/pages';

  beforeEach(() => {
    open.mockClear();
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { DOC_PAGE_CYCLE: 'Cycle' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideFakeEvents(),
        DocTreeStore,
        DocTreeActions,
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).project.set(docsProject());
    store = TestBed.inject(DocTreeStore);
    actions = TestBed.inject(DocTreeActions);
    TestBed.tick();
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
  });

  afterEach(() => http.verify());

  it('creates a sub-page, opens its parent and navigates to it', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    answer = 'Upgrade';
    actions.create(page(1));
    const request = http.expectOne({ method: 'POST', url: PAGES });
    expect(request.request.body).toEqual({ title: 'Upgrade', parentId: 1 });
    request.flush(docPage({ id: 7, title: 'Upgrade', parentId: 1, rank: 3 }));
    expect(store.find(7)?.title).toBe('Upgrade');
    expect(store.isExpanded(1)).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/projects', 'KAN', 'docs', 7]);
    expect(notify).toHaveBeenCalledWith('docs.tree.created', { appearance: 'positive' });
  });

  it('says the page limit is reached when the server refuses a new page for it', () => {
    answer = 'One more';
    actions.create(null);
    http
      .expectOne({ method: 'POST', url: PAGES })
      .flush({ code: 'DOC_QUOTA_EXCEEDED' }, { status: 409, statusText: 'Conflict' });
    expect(notify).toHaveBeenCalledWith('docs.tree.pageQuota', {
      appearance: 'negative',
      label: 'docs.tree.createFailed',
    });
  });

  it('renames a page by saving its title with the current body and version', () => {
    answer = 'Setup';
    actions.rename(page(2));
    http.expectOne(`${PAGES}/2`).flush(docPage({ id: 2, body: '# Body', version: 4 }));
    const put = http.expectOne({ method: 'PUT', url: `${PAGES}/2` });
    expect(put.request.body).toEqual({ title: 'Setup', body: '# Body', baseVersion: 4 });
    put.flush(docPage({ id: 2, title: 'Setup', parentId: 1, version: 5 }));
    expect(store.find(2)?.title).toBe('Setup');
  });

  it('does not save a rename that keeps the title', () => {
    answer = 'Install';
    actions.rename(page(2));
    http.expectNone(`${PAGES}/2`);
  });

  it('moves a page at once and reads the tree again when the server refuses', () => {
    actions.move(page(5), { parentId: 1, rank: 1 });
    expect(store.find(5)).toMatchObject({ parentId: 1, rank: 1 });
    expect(store.isExpanded(1)).toBe(true);
    http
      .expectOne(`${PAGES}/5/move`)
      .flush({ code: 'DOC_PAGE_CYCLE' }, { status: 409, statusText: 'Conflict' });
    expect(notify).toHaveBeenCalledWith('Cycle', {
      appearance: 'negative',
      label: 'docs.tree.moveFailed',
    });
    http.expectOne(PAGES).flush(SAMPLE_PAGES);
    expect(store.find(5)?.parentId).toBeNull();
  });

  it('opens the move dialog with the pages and applies its answer', () => {
    answer = { parentId: null, rank: 1 };
    const pages = store.pages();
    actions.moveTo(page(4));
    expect(open.mock.calls[0][1]).toMatchObject({ data: { pages, page: page(4) } });
    http.expectOne(`${PAGES}/4/move`).flush(page(4));
    expect(store.find(4)).toMatchObject({ parentId: null, rank: 1 });
  });

  it('deletes a page with its sub-pages after the confirmation and leaves the deleted page', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    store.selectedId.set(4);
    answer = true;
    actions.delete(page(3));
    expect(open.mock.calls[0][1]).toMatchObject({
      label: 'docs.tree.deleteTitle',
      data: { content: 'docs.tree.deleteContentTree', appearance: 'primary-destructive' },
    });
    http.expectOne({ method: 'DELETE', url: `${PAGES}/3` }).flush(null);
    expect(store.pages().map((item) => item.id)).toEqual([1, 2, 5]);
    expect(navigate).toHaveBeenCalledWith(['/projects', 'KAN', 'docs']);
  });

  it('keeps the page when the deletion is cancelled', () => {
    answer = false;
    actions.delete(page(5));
    expect(open.mock.calls[0][1]).toMatchObject({ data: { content: 'docs.tree.deleteContent' } });
    http.expectNone(`${PAGES}/5`);
  });
});

describe('brief', () => {
  it('keeps a short title and cuts a long one for a dialog heading', () => {
    expect(brief('Guide')).toBe('Guide');
    const cut = brief('x'.repeat(100));
    expect(cut).toHaveLength(40);
    expect(cut.endsWith('…')).toBe(true);
  });
});
