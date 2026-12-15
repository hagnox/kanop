// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  type TuiDialogContext,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { apiError, errorMessage } from '../../../core/api-error';
import { StoryApi } from '../../../core/backlog/story-api';
import { guardDiscard } from '../../../core/discard-guard';
import { Story } from '../../../model/backlog';

export interface StorySplitData {
  projectId: number;
  story: Story;
}

export const SPLIT_MAX = 10;

/** Legacy split: the story keeps the first name, each other name becomes a new story. */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
  ],
  selector: 'kn-story-split-dialog',
  templateUrl: './story-split-dialog.html',
  styleUrl: './story-split-dialog.scss',
})
export class StorySplitDialog {
  private readonly api = inject(StoryApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Story[], StorySplitData>>();
  protected readonly data = this.context.data;
  protected readonly max = SPLIT_MAX;

  protected readonly names = new FormArray([this.name(this.data.story.name), this.name('')]);
  protected readonly form = new FormGroup({ names: this.names });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);

  constructor() {
    guardDiscard(this.context, () => this.names.dirty);
  }

  protected add(): void {
    if (this.names.length < SPLIT_MAX) {
      this.names.push(this.name(''));
      this.names.markAsDirty();
    }
  }

  protected remove(index: number): void {
    if (this.names.length > 2) {
      this.names.removeAt(index);
      this.names.markAsDirty();
    }
  }

  protected error(index: number): string | null {
    const control = this.names.at(index);
    return this.submitted() && control.invalid
      ? this.transloco.translate('validation.required')
      : null;
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.names.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.api
      .split(
        this.data.projectId,
        this.data.story.id,
        this.names.getRawValue().map((name) => name.trim()),
      )
      .subscribe({
        next: (stories) => this.context.completeWith(stories),
        error: (error: unknown) => {
          this.loading.set(false);
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe();
        },
      });
  }

  private name(value: string): FormControl<string> {
    return new FormControl(value, {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    });
  }
}
