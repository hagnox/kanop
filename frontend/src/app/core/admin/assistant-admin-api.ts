// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AssistantConnectionResult,
  AssistantSettings,
  AssistantSettingsRequest,
} from '../../model/assistant';

const URL = '/api/v1/admin/assistant-settings';

@Service()
export class AssistantAdminApi {
  private readonly http = inject(HttpClient);

  get(): Observable<AssistantSettings> {
    return this.http.get<AssistantSettings>(URL);
  }

  update(request: AssistantSettingsRequest): Observable<AssistantSettings> {
    return this.http.put<AssistantSettings>(URL, request);
  }

  deleteApiKey(): Observable<AssistantSettings> {
    return this.http.delete<AssistantSettings>(`${URL}/api-key`);
  }

  /** Tests the saved settings, not the form being edited. */
  test(): Observable<AssistantConnectionResult> {
    return this.http.post<AssistantConnectionResult>(`${URL}/test`, null);
  }
}
