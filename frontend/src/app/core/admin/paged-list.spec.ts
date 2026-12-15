// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { Page } from '../../model/page';
import { PageFetcher, PagedList } from './paged-list';

describe('PagedList', () => {
  const create = <T>(fetch: PageFetcher<T>) =>
    TestBed.runInInjectionContext(() => new PagedList<T>(fetch, 10));

  it('loads a page and computes the page count', () => {
    const fetch = vi.fn(() => of({ items: ['a', 'b'], total: 25 }));
    const list = create(fetch);
    list.load(2);
    expect(fetch).toHaveBeenCalledWith(2, 10);
    expect(list.items()).toEqual(['a', 'b']);
    expect(list.page()).toBe(2);
    expect(list.pages()).toBe(3);
    expect(list.loading()).toBe(false);
  });

  it('keeps the backend error code on failure', () => {
    const list = create(() =>
      throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'FORBIDDEN' } })),
    );
    list.load();
    expect(list.failureCode()).toBe('FORBIDDEN');
    expect(list.loading()).toBe(false);
  });

  it('drops a stale response when a newer page is requested', () => {
    const first = new Subject<Page<string>>();
    const responses = [first, of({ items: ['new'], total: 1 })];
    const list = create(() => responses.shift()!);
    list.load(0);
    list.load(1);
    first.next({ items: ['old'], total: 1 });
    expect(list.items()).toEqual(['new']);
  });

  it('replaces one item in place', () => {
    const list = create(() =>
      of({
        items: [
          { id: 1, v: 'a' },
          { id: 2, v: 'b' },
        ],
        total: 2,
      }),
    );
    list.load();
    list.replace((item) => item.id === 2, { id: 2, v: 'c' });
    expect(list.items().map((item) => item.v)).toEqual(['a', 'c']);
  });
});
