// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../../model/page';
import {
  ReconciliationReport,
  RunFilter,
  ScriptJob,
  ScriptJobStatus,
  ScriptRun,
  ScriptingStatus,
} from '../../model/scripting';
import { pageParams } from './page-params';

const BASE = '/api/v1/admin/scripting';

@Service()
export class ScriptingAdminApi {
  private readonly http = inject(HttpClient);

  status(): Observable<ScriptingStatus> {
    return this.http.get<ScriptingStatus>(`${BASE}/status`);
  }

  reload(): Observable<ScriptingStatus> {
    return this.http.post<ScriptingStatus>(`${BASE}/reload`, null);
  }

  runs(filter: RunFilter, page: number, size: number): Observable<Page<ScriptRun>> {
    return this.http.get<Page<ScriptRun>>(`${BASE}/runs`, {
      params: pageParams(page, size, { kind: filter.kind, status: filter.status }),
    });
  }

  jobs(status: ScriptJobStatus | null, page: number, size: number): Observable<Page<ScriptJob>> {
    return this.http.get<Page<ScriptJob>>(`${BASE}/jobs`, {
      params: pageParams(page, size, { status }),
    });
  }

  retryJob(id: number): Observable<ScriptJob> {
    return this.http.post<ScriptJob>(`${BASE}/jobs/${id}/retry`, null);
  }

  runSchedule(name: string): Observable<ScriptRun> {
    return this.http.post<ScriptRun>(`${BASE}/schedules/${encodeURIComponent(name)}/run`, null);
  }

  dryRunMapping(name: string): Observable<ReconciliationReport> {
    return this.http.post<ReconciliationReport>(
      `${BASE}/mappings/${encodeURIComponent(name)}/dry-run`,
      null,
    );
  }

  applyMapping(name: string): Observable<ReconciliationReport> {
    return this.http.post<ReconciliationReport>(
      `${BASE}/mappings/${encodeURIComponent(name)}/run`,
      null,
    );
  }
}
