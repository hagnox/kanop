// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AttachmentTarget, AttachmentTargetType, ItemAttachment } from '../../model/attachment';

const SEGMENTS: Readonly<Record<AttachmentTargetType, string>> = {
  STORY: 'stories',
  TASK: 'tasks',
  FEATURE: 'features',
  RELEASE: 'releases',
  SPRINT: 'sprints',
};

/** Files attached to stories, tasks, features, releases and sprints. */
@Service()
export class AttachmentApi {
  private readonly http = inject(HttpClient);

  /** Oldest first. */
  list(projectId: number, target: AttachmentTarget): Observable<ItemAttachment[]> {
    return this.http.get<ItemAttachment[]>(this.itemPath(projectId, target));
  }

  /** The file's own name becomes the attachment's name; the server reads the type from the bytes. */
  add(projectId: number, target: AttachmentTarget, file: File): Observable<ItemAttachment> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<ItemAttachment>(this.itemPath(projectId, target), body);
  }

  delete(projectId: number, attachmentId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/projects/${projectId}/attachments/${attachmentId}`);
  }

  private itemPath(projectId: number, { type, id }: AttachmentTarget): string {
    return `/api/v1/projects/${projectId}/${SEGMENTS[type]}/${id}/attachments`;
  }
}
