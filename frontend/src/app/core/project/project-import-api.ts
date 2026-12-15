// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Project } from '../../model/project';
import { ProjectImportPreview, ProjectImportRequest } from '../../model/project-import';

const IMPORTS = '/api/v1/project-imports';

/**
 * Project import: upload the export (a Kanop zip, or an iceScrum XML or zip, as the raw body), read the preview,
 * then create or cancel.
 */
@Service()
export class ProjectImportApi {
  private readonly http = inject(HttpClient);

  upload(file: Blob): Observable<ProjectImportPreview> {
    return this.http.post<ProjectImportPreview>(IMPORTS, file, {
      // Always plain bytes: the server tells the formats apart by content, and a type the browser guessed (such as
      // multipart/...) could make the server try to parse the body.
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  }

  create(importId: string, request: ProjectImportRequest): Observable<Project> {
    return this.http.post<Project>(`${IMPORTS}/${importId}`, request);
  }

  cancel(importId: string): Observable<void> {
    return this.http.delete<void>(`${IMPORTS}/${importId}`);
  }
}
