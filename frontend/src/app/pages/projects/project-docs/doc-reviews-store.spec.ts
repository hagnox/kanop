// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DocContainer } from '../../../core/docs/doc-container';
import { DocPageToReview } from '../../../model/doc';
import { DocReviewsStore } from './doc-reviews-store';
import { DocTreeStore } from './doc-tree-store';
import { docReview } from './testing';

const REVIEWS = '/api/v1/projects/5/docs/reviews';

function toReview(pageId: number): DocPageToReview {
  return {
    pageId,
    uid: pageId,
    reference: `KAN-D${pageId}`,
    title: 'Signing',
    repositoryId: 41,
    repositoryPath: 'acme/kanop',
    repositoryWebUrl: null,
    reviews: [docReview()],
  };
}

describe('DocReviewsStore', () => {
  let http: HttpTestingController;
  const active = signal(true);
  const projectId = signal<number | null>(5);

  function create(): DocReviewsStore {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        DocReviewsStore,
        { provide: DocTreeStore, useValue: { projectId } },
        { provide: DocContainer, useValue: { codeLinks: active } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(DocReviewsStore);
    TestBed.tick();
    return store;
  }

  beforeEach(() => {
    active.set(true);
    projectId.set(5);
  });

  afterEach(() => http.verify());

  it('counts the pages to review once read, and forgets a page marked reviewed', () => {
    const store = create();
    expect(store.count()).toBeNull();
    http.expectOne(REVIEWS).flush([toReview(2), toReview(3)]);
    expect(store.count()).toBe(2);

    store.reviewed(2);
    expect(store.pages().map(({ pageId }) => pageId)).toEqual([3]);
    expect(store.count()).toBe(1);
  });

  it('reads by itself only while the app is on, and on demand with the app off', () => {
    active.set(false);
    const store = create();
    http.expectNone(REVIEWS);
    store.refresh();
    http.expectOne(REVIEWS).flush([toReview(2)]);
    expect(store.count()).toBe(1);
  });

  it('reads nothing in a documentation space', () => {
    projectId.set(null);
    const store = create();
    store.load();
    http.expectNone(REVIEWS);
    expect(store.count()).toBeNull();
  });

  it('does not read again while a read is on its way', () => {
    const store = create();
    store.refresh();
    http.expectOne(REVIEWS).flush([]);
    store.refresh();
    http.expectOne(REVIEWS).flush([toReview(2)]);
    expect(store.count()).toBe(1);
  });

  it('reads the new project when the project changes while the old read is on its way', () => {
    const store = create();
    const old = http.expectOne(REVIEWS);
    projectId.set(6);
    TestBed.tick();
    const next = http.expectOne('/api/v1/projects/6/docs/reviews');
    old.flush([toReview(2), toReview(3)]);
    expect(store.state()).toBe('loading');
    next.flush([toReview(4)]);
    expect(store.count()).toBe(1);
  });

  it('says when the list could not be read', () => {
    const store = create();
    http.expectOne(REVIEWS).flush(null, { status: 500, statusText: 'Error' });
    expect(store.state()).toBe('failed');
    expect(store.count()).toBeNull();
  });
});
