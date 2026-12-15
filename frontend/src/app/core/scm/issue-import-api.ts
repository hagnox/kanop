// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ForgeIssuePage, ISSUES_PER_PAGE, IssueImportResult, IssueQuery } from '../../model/scm';

/** Issues of a linked repository, read from the forge, and their import as sandbox stories. */
@Service()
export class IssueImportApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number, repositoryId: number): string {
    return `/api/v1/projects/${projectId}/scm/repositories/${repositoryId}/issues`;
  }

  list(projectId: number, repositoryId: number, query: IssueQuery): Observable<ForgeIssuePage> {
    let params = new HttpParams()
      .set('state', query.state)
      .set('page', query.page)
      .set('perPage', query.perPage ?? ISSUES_PER_PAGE);
    if (query.label) {
      params = params.set('label', query.label);
    }
    return this.http.get<ForgeIssuePage>(this.base(projectId, repositoryId), { params });
  }

  import(
    projectId: number,
    repositoryId: number,
    numbers: number[],
  ): Observable<IssueImportResult[]> {
    return this.http.post<IssueImportResult[]>(`${this.base(projectId, repositoryId)}/import`, {
      numbers,
    });
  }
}
