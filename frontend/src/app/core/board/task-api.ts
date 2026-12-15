// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Story } from '../../model/backlog';
import {
  DailyTasks,
  MyProjectTasks,
  SprintTaskType,
  Task,
  TaskRequest,
  TaskState,
} from '../../model/task';

@Service()
export class TaskApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}`;
  }

  listBySprint(projectId: number, sprintId: number): Observable<Task[]> {
    return this.http.get<Task[]>(`${this.base(projectId)}/sprints/${sprintId}/tasks`);
  }

  listByStory(projectId: number, storyId: number): Observable<Task[]> {
    return this.http.get<Task[]>(`${this.base(projectId)}/stories/${storyId}/tasks`);
  }

  get(projectId: number, id: number): Observable<Task> {
    return this.http.get<Task>(`${this.base(projectId)}/tasks/${id}`);
  }

  createForStory(projectId: number, storyId: number, request: TaskRequest): Observable<Task> {
    return this.http.post<Task>(`${this.base(projectId)}/stories/${storyId}/tasks`, request);
  }

  copyRecurrent(projectId: number, sprintId: number): Observable<Task[]> {
    return this.http.post<Task[]>(
      `${this.base(projectId)}/sprints/${sprintId}/tasks/copy-recurrent`,
      null,
    );
  }

  createForSprint(projectId: number, sprintId: number, request: TaskRequest): Observable<Task> {
    return this.http.post<Task>(`${this.base(projectId)}/sprints/${sprintId}/tasks`, request);
  }

  update(projectId: number, id: number, request: TaskRequest): Observable<Task> {
    return this.http.put<Task>(`${this.base(projectId)}/tasks/${id}`, request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/tasks/${id}`);
  }

  /**
   * Moves a task to a state, or to a Scrum board column (the column category wins). `storyId` moves
   * it into that story's row, `type` into the urgent or recurrent lane; never both.
   */
  setState(
    projectId: number,
    id: number,
    state: TaskState,
    rank?: number,
    columnId?: number,
    placement: { storyId?: number; type?: SprintTaskType } = {},
  ): Observable<Task> {
    const body = {
      state,
      ...(rank === undefined ? {} : { rank }),
      ...(columnId === undefined ? {} : { columnId }),
      ...(placement.storyId === undefined ? {} : { storyId: placement.storyId }),
      ...(placement.type === undefined ? {} : { type: placement.type }),
    };
    return this.http.put<Task>(`${this.base(projectId)}/tasks/${id}/state`, body);
  }

  /** Under another open story of the project, wherever it is planned (backend `TaskService.moveToStory`). */
  moveToStory(projectId: number, id: number, storyId: number): Observable<Task> {
    return this.http.put<Task>(`${this.base(projectId)}/tasks/${id}/story`, { storyId });
  }

  setEstimation(projectId: number, id: number, estimation: number): Observable<Task> {
    return this.http.put<Task>(`${this.base(projectId)}/tasks/${id}/estimation`, { estimation });
  }

  rank(projectId: number, id: number, rank: number): Observable<Task[]> {
    return this.http.put<Task[]>(`${this.base(projectId)}/tasks/${id}/rank`, { rank });
  }

  take(projectId: number, id: number): Observable<Task> {
    return this.http.post<Task>(`${this.base(projectId)}/tasks/${id}/take`, null);
  }

  release(projectId: number, id: number): Observable<Task> {
    return this.http.post<Task>(`${this.base(projectId)}/tasks/${id}/release`, null);
  }

  copy(projectId: number, id: number): Observable<Task> {
    return this.http.post<Task>(`${this.base(projectId)}/tasks/${id}/copy`, null);
  }

  turnIntoStory(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(`${this.base(projectId)}/tasks/${id}/turn-into-story`, null);
  }

  mine(): Observable<MyProjectTasks[]> {
    return this.http.get<MyProjectTasks[]>('/api/v1/me/tasks');
  }

  daily(projectId: number, days: number): Observable<DailyTasks> {
    return this.http.get<DailyTasks>(`${this.base(projectId)}/daily-tasks`, { params: { days } });
  }

  setBlocked(projectId: number, id: number, blocked: boolean): Observable<Task> {
    return this.http.put<Task>(`${this.base(projectId)}/tasks/${id}/blocked`, { blocked });
  }
}
