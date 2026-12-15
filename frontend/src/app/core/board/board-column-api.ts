// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BoardColumn, BoardColumnRequest, BoardType } from '../../model/board-column';

@Service()
export class BoardColumnApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/board-columns`;
  }

  list(projectId: number, board: BoardType): Observable<BoardColumn[]> {
    return this.http.get<BoardColumn[]>(this.base(projectId), { params: { board } });
  }

  create(
    projectId: number,
    board: BoardType,
    request: BoardColumnRequest,
  ): Observable<BoardColumn> {
    return this.http.post<BoardColumn>(this.base(projectId), request, { params: { board } });
  }

  update(projectId: number, id: number, request: BoardColumnRequest): Observable<BoardColumn> {
    return this.http.put<BoardColumn>(`${this.base(projectId)}/${id}`, request);
  }

  move(projectId: number, id: number, rank: number): Observable<BoardColumn[]> {
    return this.http.put<BoardColumn[]>(`${this.base(projectId)}/${id}/position`, { rank });
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/${id}`);
  }
}
