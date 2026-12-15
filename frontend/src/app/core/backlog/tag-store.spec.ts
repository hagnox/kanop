// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { tag } from './testing';
import { TagStore } from './tag-store';

describe('TagStore', () => {
  let store: TagStore;
  let http: HttpTestingController;
  const url = (projectId: number) => `/api/v1/projects/${projectId}/tags?includeArchived=true`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(TagStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads a project catalogue once and finds tags ignoring case', () => {
    const catalog = store.catalog(5);
    expect(catalog()).toBeNull();
    http.expectOne(url(5)).flush([tag({ name: 'Java' })]);
    expect(catalog()!.get('java')!.color).toBe('#297afc');
    store.catalog(5);
    http.expectNone(url(5));
  });

  it('reads again every project after a global change', () => {
    store.catalog(5);
    store.catalog(6);
    http.expectOne(url(5)).flush([]);
    http.expectOne(url(6)).flush([]);
    store.refresh(null);
    http.expectOne(url(5)).flush([tag({ name: 'Bug' })]);
    http.expectOne(url(6)).flush([]);
    expect(store.catalog(5)()!.has('bug')).toBe(true);
  });

  it('reads again on open only a catalogue older than the limit', () => {
    store.catalog(5);
    http.expectOne(url(5)).flush([]);
    store.revalidate(5);
    http.expectNone(url(5));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    store.revalidate(5);
    vi.restoreAllMocks();
    http.expectOne(url(5)).flush([]);
  });

  it('reads again on open a catalogue whose read failed', () => {
    store.catalog(5);
    http.expectOne(url(5)).flush(null, { status: 500, statusText: 'Error' });
    store.revalidate(5);
    http.expectOne(url(5)).flush([]);
  });

  it('asks again after a failed read and answers on the same signal', () => {
    const first = store.catalog(5);
    http.expectOne(url(5)).flush(null, { status: 500, statusText: 'Error' });
    store.catalog(5);
    http.expectOne(url(5)).flush([tag({ name: 'Java' })]);
    expect(first()!.has('java')).toBe(true);
  });

  it('keeps what was read when a user signs in, forgets it when they leave', () => {
    const auth = TestBed.inject(Auth);
    store.catalog(5);
    http.expectOne(url(5)).flush([]);
    auth.me.set({ id: 99 } as never);
    TestBed.tick();
    store.catalog(5);
    http.expectNone(url(5));
    auth.me.set(null);
    TestBed.tick();
    store.catalog(5);
    http.expectOne(url(5)).flush([]);
  });
});
