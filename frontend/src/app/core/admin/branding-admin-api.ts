// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BrandingSetup } from '../../model/branding';

/** Read only: the branding is set in the branding folder on the server, never through the API. */
@Service()
export class BrandingAdminApi {
  private readonly http = inject(HttpClient);

  get(): Observable<BrandingSetup> {
    return this.http.get<BrandingSetup>('/api/v1/admin/branding');
  }
}
