// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SearchResults, SearchScope } from '../../model/search';

/** Global search over the stories, tasks, features and pages of the projects the user can read. */
@Service()
export class SearchApi {
  private readonly http = inject(HttpClient);

  search(query: string, scope: SearchScope = {}): Observable<SearchResults> {
    let params = new HttpParams().set('q', query);
    if (scope.projectId !== undefined) {
      params = params.set('projectId', scope.projectId);
    }
    if (scope.type !== undefined) {
      params = params.set('type', scope.type);
    }
    if (scope.page !== undefined) {
      params = params.set('page', scope.page);
    }
    return this.http.get<SearchResults>('/api/v1/search', { params });
  }
}
