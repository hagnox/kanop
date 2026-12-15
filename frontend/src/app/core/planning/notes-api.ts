// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  GeneratedNotes,
  NotesTarget,
  NotesTemplate,
  NotesTemplateRequest,
} from '../../model/notes';

/** Release and sprint notes: the project's notes templates and the text they generate. */
@Service()
export class NotesApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}`;
  }

  list(projectId: number): Observable<NotesTemplate[]> {
    return this.http.get<NotesTemplate[]>(`${this.base(projectId)}/notes-templates`);
  }

  create(projectId: number, request: NotesTemplateRequest): Observable<NotesTemplate> {
    return this.http.post<NotesTemplate>(`${this.base(projectId)}/notes-templates`, request);
  }

  /** Replaces the whole section list with the one sent. */
  update(projectId: number, id: number, request: NotesTemplateRequest): Observable<NotesTemplate> {
    return this.http.put<NotesTemplate>(`${this.base(projectId)}/notes-templates/${id}`, request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/notes-templates/${id}`);
  }

  generate(projectId: number, target: NotesTarget, templateId: number): Observable<GeneratedNotes> {
    return this.http.get<GeneratedNotes>(
      `${this.base(projectId)}/${target.kind}s/${target.id}/notes`,
      { params: { templateId } },
    );
  }
}
