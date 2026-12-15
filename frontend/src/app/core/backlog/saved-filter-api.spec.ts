// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SavedFilterRequest } from '../../model/saved-filter';
import { SavedFilterApi } from './saved-filter-api';

describe('SavedFilterApi', () => {
  let api: SavedFilterApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/saved-filters';
  const request: SavedFilterRequest = {
    name: 'Defects',
    shared: false,
    search: null,
    featureId: null,
    storyType: 'DEFECT',
    tag: null,
    creatorIds: [],
    actorId: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SavedFilterApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expectCall = (method: string, url: string, body?: unknown) => {
    const req = http.expectOne(url);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(null);
  };

  it('lists, creates, updates and deletes saved filters', () => {
    api.list(5).subscribe();
    expectCall('GET', base);
    api.create(5, request).subscribe();
    expectCall('POST', base, request);
    api.update(5, 8, request).subscribe();
    expectCall('PUT', `${base}/8`, request);
    api.delete(5, 8).subscribe();
    expectCall('DELETE', `${base}/8`);
  });
});
