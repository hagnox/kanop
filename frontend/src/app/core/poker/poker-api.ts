// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';
import { PokerVote } from '../../model/poker';

/** Planning poker votes of the planning-poker app (Product Owner, Scrum Master and developers). */
@Service()
export class PokerApi {
  private readonly http = inject(HttpClient);
  private readonly saved = new Subject<PokerVote>();
  /**
   * Every vote this tab changed, as the server answered: the tab skips the events of its own
   * changes, so the lists showing open votes learn them here.
   */
  readonly changed: Observable<PokerVote> = this.saved.asObservable();

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/poker-votes`;
  }

  /** The open votes of the project, or every vote of one story (newest first). */
  list(projectId: number, storyId?: number): Observable<PokerVote[]> {
    const params: Record<string, number> = storyId === undefined ? {} : { storyId };
    return this.http.get<PokerVote[]>(this.base(projectId), { params });
  }

  get(projectId: number, voteId: number): Observable<PokerVote> {
    return this.http.get<PokerVote>(`${this.base(projectId)}/${voteId}`);
  }

  open(projectId: number, storyId: number): Observable<PokerVote> {
    return this.write(
      this.http.post<PokerVote>(this.base(projectId), null, { params: { storyId } }),
    );
  }

  play(projectId: number, voteId: number, card: string): Observable<PokerVote> {
    return this.write(this.http.put<PokerVote>(`${this.base(projectId)}/${voteId}/card`, { card }));
  }

  reveal(projectId: number, voteId: number): Observable<PokerVote> {
    return this.write(this.http.post<PokerVote>(`${this.base(projectId)}/${voteId}/reveal`, null));
  }

  newRound(projectId: number, voteId: number): Observable<PokerVote> {
    return this.write(this.http.post<PokerVote>(`${this.base(projectId)}/${voteId}/rounds`, null));
  }

  estimate(projectId: number, voteId: number, effort: number): Observable<PokerVote> {
    return this.write(
      this.http.post<PokerVote>(`${this.base(projectId)}/${voteId}/estimate`, { effort }),
    );
  }

  close(projectId: number, voteId: number): Observable<PokerVote> {
    return this.write(this.http.post<PokerVote>(`${this.base(projectId)}/${voteId}/close`, null));
  }

  private write(request: Observable<PokerVote>): Observable<PokerVote> {
    return request.pipe(tap((vote) => this.saved.next(vote)));
  }
}
