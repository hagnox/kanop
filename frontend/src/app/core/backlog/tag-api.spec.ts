// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Tag } from '../../model/tag';
import { TagApi } from './tag-api';

describe('TagApi', () => {
  it('lists the tag catalogue of a project, optionally by prefix', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(TagApi);
    const http = TestBed.inject(HttpTestingController);
    const java: Tag = {
      id: 1,
      name: 'Java',
      color: '#ff6b1c',
      description: null,
      scope: 'PROJECT',
      projectId: 5,
      archived: false,
    };
    let all: Tag[] = [];
    api.list(5).subscribe((tags) => (all = tags));
    http.expectOne('/api/v1/projects/5/tags').flush([java]);
    api.list(5, 'ja').subscribe();
    http.expectOne('/api/v1/projects/5/tags?term=ja').flush([]);
    expect(all).toEqual([java]);
    http.verify();
  });
});
