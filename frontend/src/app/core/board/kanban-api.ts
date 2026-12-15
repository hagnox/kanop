// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Story } from '../../model/backlog';

@Service()
export class KanbanApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/kanban/stories`;
  }

  list(projectId: number): Observable<Story[]> {
    return this.http.get<Story[]>(this.base(projectId));
  }

  move(projectId: number, storyId: number, columnId: number, rank?: number): Observable<Story> {
    return this.http.put<Story>(`${this.base(projectId)}/${storyId}`, { columnId, rank });
  }
}
