// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CumulativeFlow,
  KanbanMetrics,
  ParkingLot,
  ProjectVelocity,
  ReleaseReport,
  SprintReport,
} from '../../model/report';

@Service()
export class ReportApi {
  private readonly http = inject(HttpClient);

  sprint(projectId: number, sprintId: number): Observable<SprintReport> {
    return this.http.get<SprintReport>(`/api/v1/projects/${projectId}/sprints/${sprintId}/report`);
  }

  release(projectId: number, releaseId: number): Observable<ReleaseReport> {
    return this.http.get<ReleaseReport>(
      `/api/v1/projects/${projectId}/releases/${releaseId}/report`,
    );
  }

  /** The whole project without a release, else the stories planned in the release. */
  parkingLot(projectId: number, releaseId: number | null = null): Observable<ParkingLot> {
    const path = releaseId === null ? '' : `/releases/${releaseId}`;
    return this.http.get<ParkingLot>(`/api/v1/projects/${projectId}${path}/parking-lot`);
  }

  /** The whole project without a release, else the points of that release. */
  cumulativeFlow(projectId: number, releaseId: number | null = null): Observable<CumulativeFlow> {
    const path = releaseId === null ? '' : `/releases/${releaseId}`;
    return this.http.get<CumulativeFlow>(`/api/v1/projects/${projectId}${path}/cumulative-flow`);
  }

  projectVelocity(projectId: number): Observable<ProjectVelocity> {
    return this.http.get<ProjectVelocity>(`/api/v1/projects/${projectId}/velocity`);
  }

  /** Dates are ISO days; the server defaults to the last 12 weeks up to today. */
  kanbanMetrics(projectId: number, from?: string, to?: string): Observable<KanbanMetrics> {
    let params = new HttpParams();
    if (from) {
      params = params.set('from', from);
    }
    if (to) {
      params = params.set('to', to);
    }
    return this.http.get<KanbanMetrics>(`/api/v1/projects/${projectId}/kanban/metrics`, { params });
  }
}
