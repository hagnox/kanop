// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ProjectPreferences, ProjectPreferencesUpdate } from '../../model/project';

/** Project settings > Preferences: read by every member, changed by PO / SM. */
@Service()
export class ProjectPreferencesApi {
  private readonly http = inject(HttpClient);

  get(projectId: number): Observable<ProjectPreferences> {
    return this.http.get<ProjectPreferences>(`/api/v1/projects/${projectId}/preferences`);
  }

  update(projectId: number, update: ProjectPreferencesUpdate): Observable<ProjectPreferences> {
    return this.http.put<ProjectPreferences>(`/api/v1/projects/${projectId}/preferences`, update);
  }
}
