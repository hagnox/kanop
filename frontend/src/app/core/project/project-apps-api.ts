// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ProjectApp } from '../../model/apps';

/** Project settings > Apps: the catalogue as the project sees it, switched on and off by PO / SM. */
@Service()
export class ProjectAppsApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/apps`;
  }

  list(projectId: number): Observable<ProjectApp[]> {
    return this.http.get<ProjectApp[]>(this.base(projectId));
  }

  enable(projectId: number, appId: string): Observable<ProjectApp> {
    return this.http.post<ProjectApp>(
      `${this.base(projectId)}/${encodeURIComponent(appId)}/enable`,
      null,
    );
  }

  disable(projectId: number, appId: string): Observable<ProjectApp> {
    return this.http.post<ProjectApp>(
      `${this.base(projectId)}/${encodeURIComponent(appId)}/disable`,
      null,
    );
  }
}
