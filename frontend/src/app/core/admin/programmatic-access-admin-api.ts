// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ProgrammaticAccess, ProgrammaticAccessUpdate } from '../../model/programmatic-access';

const URL = '/api/v1/admin/programmatic-access';

@Service()
export class ProgrammaticAccessAdminApi {
  private readonly http = inject(HttpClient);

  get(): Observable<ProgrammaticAccess> {
    return this.http.get<ProgrammaticAccess>(URL);
  }

  update(request: ProgrammaticAccessUpdate): Observable<ProgrammaticAccess> {
    return this.http.put<ProgrammaticAccess>(URL, request);
  }
}
