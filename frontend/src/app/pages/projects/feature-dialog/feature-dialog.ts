// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, type TuiDialogContext, TuiNotificationService } from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';
import { catchError, of } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { guardDiscard } from '../../../core/discard-guard';
import { Feature } from '../../../model/backlog';
import { FeatureForm, featureFormGroup } from '../feature-form/feature-form';
import { nextColor } from '../../../core/color/color-palette';

export interface FeatureDialogData {
  projectId: number;
}

/** Creates a feature; existing features are edited in the feature details panel. */
@Component({
  imports: [FeatureForm, TranslocoPipe, TuiButton, TuiButtonLoading],
  selector: 'kn-feature-dialog',
  styleUrl: './feature-dialog.scss',
  templateUrl: './feature-dialog.html',
})
export class FeatureDialog {
  private readonly api = inject(FeatureApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Feature, FeatureDialogData>>();
  protected readonly data = this.context.data;

  protected readonly form = featureFormGroup(null);
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
    this.api
      .list(this.data.projectId)
      .pipe(catchError(() => of([] as Feature[])))
      .subscribe((features) => {
        const color = this.form.controls.color;
        if (color.pristine) {
          color.setValue(nextColor(features.map((feature) => feature.color)));
        }
      });
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.api.create(this.data.projectId, this.form.getRawValue()).subscribe({
      next: (saved) => this.context.completeWith(saved),
      error: (error: unknown) => {
        this.loading.set(false);
        const { code } = apiError(error);
        if (code === 'FEATURE_NAME_TAKEN') {
          this.nameTaken.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate('backlog.features.saveFailed'),
          })
          .subscribe();
      },
    });
  }
}
