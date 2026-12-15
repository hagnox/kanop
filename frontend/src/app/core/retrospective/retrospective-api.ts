// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  RetrospectiveActionRequest,
  RetrospectiveBoard,
  RetrospectiveCardRequest,
  RetrospectiveSummary,
  RetrospectiveTemplate,
} from '../../model/retrospective';

/** Retrospective boards of the retrospective app; every answer is the board as the caller sees it. */
@Service()
export class RetrospectiveApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/retrospectives`;
  }

  private board(projectId: number, id: number): string {
    return `${this.base(projectId)}/${id}`;
  }

  private card(projectId: number, id: number, cardId: number): string {
    return `${this.board(projectId, id)}/cards/${cardId}`;
  }

  listForSprint(projectId: number, sprintId: number): Observable<RetrospectiveSummary[]> {
    return this.http.get<RetrospectiveSummary[]>(this.base(projectId), {
      params: { sprintId },
    });
  }

  get(projectId: number, id: number): Observable<RetrospectiveBoard> {
    return this.http.get<RetrospectiveBoard>(this.board(projectId, id));
  }

  open(
    projectId: number,
    sprintId: number,
    template: RetrospectiveTemplate,
  ): Observable<RetrospectiveBoard> {
    return this.http.post<RetrospectiveBoard>(this.base(projectId), { sprintId, template });
  }

  close(projectId: number, id: number): Observable<RetrospectiveBoard> {
    return this.http.post<RetrospectiveBoard>(`${this.board(projectId, id)}/close`, null);
  }

  addCard(
    projectId: number,
    id: number,
    request: RetrospectiveCardRequest,
  ): Observable<RetrospectiveBoard> {
    return this.http.post<RetrospectiveBoard>(`${this.board(projectId, id)}/cards`, request);
  }

  updateCard(
    projectId: number,
    id: number,
    cardId: number,
    request: RetrospectiveCardRequest,
  ): Observable<RetrospectiveBoard> {
    return this.http.put<RetrospectiveBoard>(this.card(projectId, id, cardId), request);
  }

  deleteCard(projectId: number, id: number, cardId: number): Observable<RetrospectiveBoard> {
    return this.http.delete<RetrospectiveBoard>(this.card(projectId, id, cardId));
  }

  vote(projectId: number, id: number, cardId: number): Observable<RetrospectiveBoard> {
    return this.http.post<RetrospectiveBoard>(`${this.card(projectId, id, cardId)}/vote`, null);
  }

  unvote(projectId: number, id: number, cardId: number): Observable<RetrospectiveBoard> {
    return this.http.delete<RetrospectiveBoard>(`${this.card(projectId, id, cardId)}/vote`);
  }

  createAction(
    projectId: number,
    id: number,
    cardId: number,
    request: RetrospectiveActionRequest,
  ): Observable<RetrospectiveBoard> {
    return this.http.post<RetrospectiveBoard>(
      `${this.card(projectId, id, cardId)}/action`,
      request,
    );
  }
}
