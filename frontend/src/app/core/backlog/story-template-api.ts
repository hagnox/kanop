// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApplyTemplateResult,
  StoryTemplate,
  StoryTemplateRequest,
} from '../../model/story-template';

@Service()
export class StoryTemplateApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}`;
  }

  list(projectId: number): Observable<StoryTemplate[]> {
    return this.http.get<StoryTemplate[]>(`${this.base(projectId)}/story-templates`);
  }

  create(projectId: number, request: StoryTemplateRequest): Observable<StoryTemplate> {
    return this.http.post<StoryTemplate>(`${this.base(projectId)}/story-templates`, request);
  }

  /** Replaces the whole task list with the one sent. */
  update(projectId: number, id: number, request: StoryTemplateRequest): Observable<StoryTemplate> {
    return this.http.put<StoryTemplate>(`${this.base(projectId)}/story-templates/${id}`, request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/story-templates/${id}`);
  }

  /** Creates the template tasks on the story, skipping names it already has. */
  apply(projectId: number, storyId: number, templateId: number): Observable<ApplyTemplateResult> {
    return this.http.post<ApplyTemplateResult>(
      `${this.base(projectId)}/stories/${storyId}/apply-template`,
      { templateId },
    );
  }
}
