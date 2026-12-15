// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, TuiError, TuiInput, TuiLabel, TuiNotificationService } from '@taiga-ui/core';
import { TuiButtonLoading, TuiTextarea } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { validationMessage } from '../../../core/form-error';
import { HasUnsavedChanges } from '../../../core/routing/unsaved-changes-guard';
import { TeamApi } from '../../../core/team/team-api';
import { TEAM_DESCRIPTION_MAX_LENGTH, TEAM_NAME_MAX_LENGTH, Team } from '../../../model/team';

/** Name and description of a team: creates one when `team` is null, else saves its changes. */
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
    TuiTextarea,
  ],
  selector: 'kn-team-form',
  styleUrl: './team-form.scss',
  templateUrl: './team-form.html',
})
export class TeamForm implements HasUnsavedChanges {
  private readonly api = inject(TeamApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly team = input<Team | null>(null);
  readonly saved = output<Team>();

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(TEAM_NAME_MAX_LENGTH)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(TEAM_DESCRIPTION_MAX_LENGTH)],
    }),
  });
  protected readonly creating = computed(() => this.team() === null);
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  private readonly nameTaken = signal(false);
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly dirty = computed(() => {
    this.values();
    return this.form.dirty;
  });
  protected readonly nameError = computed(() => {
    this.values();
    if (this.nameTaken()) {
      return this.transloco.translate('errors.TEAM_NAME_TAKEN');
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.name.errors)
      : null;
  });
  protected readonly descriptionError = computed(() => {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.description.errors)
      : null;
  });

  constructor() {
    effect(() => this.fill(this.team()));
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected clearNameTaken(): void {
    this.nameTaken.set(false);
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.saving() || !this.form.dirty) {
      return;
    }
    const { name, description } = this.form.getRawValue();
    const request = { name: name.trim(), description: description.trim() || null };
    const team = this.team();
    this.saving.set(true);
    (team ? this.api.update(team.id, request) : this.api.create(request)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.fill(result);
        this.notifications
          .open(
            this.transloco.translate(team ? 'teams.form.saved' : 'teams.form.created', {
              name: result.name,
            }),
            { appearance: 'positive' },
          )
          .subscribe();
        this.saved.emit(result);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (code === 'TEAM_NAME_TAKEN') {
          this.nameTaken.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate('teams.form.failed'),
          })
          .subscribe();
      },
    });
  }

  private fill(team: Team | null): void {
    this.form.reset({ name: team?.name ?? '', description: team?.description ?? '' });
    this.submitted.set(false);
    this.nameTaken.set(false);
  }
}
