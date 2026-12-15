// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { ScriptingAdminApi } from './scripting-admin-api';

/** Whether this instance runs scripts (KANOP_SCRIPTING_DIR set), from the scripting status. */
@Service()
export class ScriptingAvailability {
  private readonly api = inject(ScriptingAdminApi);
  private answer?: Observable<boolean>;

  // The folder is only read at server start, so one answer holds for the session; a failed read
  // counts as off and is asked again next time.
  enabled(): Observable<boolean> {
    this.answer ??= this.api.status().pipe(
      map((status) => status.enabled),
      catchError(() => {
        this.answer = undefined;
        return of(false);
      }),
      shareReplay(1),
    );
    return this.answer;
  }
}
