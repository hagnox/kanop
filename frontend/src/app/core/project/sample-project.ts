// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { EMPTY, Observable, catchError } from 'rxjs';
import { Project } from '../../model/project';
import { apiError, errorMessage } from '../api-error';
import { ProjectApi } from './project-api';

/** Creates the sample project; a refusal is shown to the user and ends the stream without a value. */
@Service()
export class SampleProject {
  private readonly api = inject(ProjectApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  create(): Observable<Project> {
    return this.api.createSample().pipe(
      catchError((error: unknown) => {
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('projects.sample.failed'),
          })
          .subscribe();
        return EMPTY;
      }),
    );
  }
}
