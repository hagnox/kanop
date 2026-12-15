// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Preferences } from '../../model/preferences';

@Service()
export class PreferencesApi {
  private readonly http = inject(HttpClient);

  get(): Observable<Preferences> {
    return this.http.get<Preferences>('/api/v1/me/preferences');
  }

  update(preferences: Preferences): Observable<Preferences> {
    return this.http.put<Preferences>('/api/v1/me/preferences', preferences);
  }
}
