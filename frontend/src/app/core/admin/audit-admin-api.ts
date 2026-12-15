// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuditEvent, AuditExportFormat, AuditFilter, AuditSettings } from '../../model/audit';
import { Page } from '../../model/page';
import { appUrl } from '../app-url';
import { filterParams, pageParams } from './page-params';

@Service()
export class AuditAdminApi {
  private readonly http = inject(HttpClient);

  events(filter: AuditFilter, page: number, size: number): Observable<Page<AuditEvent>> {
    return this.http.get<Page<AuditEvent>>('/api/v1/admin/audit-events', {
      params: pageParams(page, size, { ...filter }),
    });
  }

  /** Address of the file export of the filtered events, downloaded by the browser with the session cookie. */
  exportUrl(filter: AuditFilter, format: AuditExportFormat): string {
    const params = filterParams({ ...filter }).set('format', format);
    return `${appUrl('/api/v1/admin/audit-events/export')}?${params.toString()}`;
  }

  settings(): Observable<AuditSettings> {
    return this.http.get<AuditSettings>('/api/v1/admin/audit-settings');
  }

  updateSettings(settings: AuditSettings): Observable<AuditSettings> {
    return this.http.put<AuditSettings>('/api/v1/admin/audit-settings', settings);
  }
}
