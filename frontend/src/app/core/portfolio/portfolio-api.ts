// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  Portfolio,
  PortfolioAlignment,
  PortfolioMember,
  PortfolioProgress,
  PortfolioRequest,
  PortfolioRole,
} from '../../model/portfolio';

const BASE = '/api/v1/portfolios';

/** The portfolios the caller is a member of, and their business owners' changes. */
@Service()
export class PortfolioApi {
  private readonly http = inject(HttpClient);

  list(): Observable<Portfolio[]> {
    return this.http.get<Portfolio[]>(BASE);
  }

  /** The creator becomes its business owner. */
  create(request: PortfolioRequest): Observable<Portfolio> {
    return this.http.post<Portfolio>(BASE, request);
  }

  get(portfolioId: number): Observable<Portfolio> {
    return this.http.get<Portfolio>(`${BASE}/${portfolioId}`);
  }

  /** Business owners; the projects listed replace the portfolio's. */
  update(portfolioId: number, request: PortfolioRequest): Observable<Portfolio> {
    return this.http.put<Portfolio>(`${BASE}/${portfolioId}`, request);
  }

  /** Business owners; the projects stay, outside any portfolio. */
  delete(portfolioId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/${portfolioId}`);
  }

  members(portfolioId: number): Observable<PortfolioMember[]> {
    return this.http.get<PortfolioMember[]>(`${BASE}/${portfolioId}/members`);
  }

  /** Business owners; adds the user or changes their role, answers every member. */
  setMember(
    portfolioId: number,
    userId: number,
    role: PortfolioRole,
  ): Observable<PortfolioMember[]> {
    return this.http.put<PortfolioMember[]>(`${BASE}/${portfolioId}/members/${userId}`, { role });
  }

  /** Business owners, or the member leaving; the last business owner stays. */
  removeMember(portfolioId: number, userId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/${portfolioId}/members/${userId}`);
  }

  /** Whether the projects' coming release and sprint dates match (legacy synchronizedProjects). */
  alignment(portfolioId: number): Observable<PortfolioAlignment> {
    return this.http.get<PortfolioAlignment>(`${BASE}/${portfolioId}/alignment`);
  }

  progress(portfolioId: number): Observable<PortfolioProgress> {
    return this.http.get<PortfolioProgress>(`${BASE}/${portfolioId}/progress`);
  }
}
