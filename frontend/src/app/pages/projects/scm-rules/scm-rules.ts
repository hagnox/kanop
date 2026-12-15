// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiLabel, TuiNotificationService } from '@taiga-ui/core';
import { TuiButtonLoading, TuiSkeleton, TuiSwitch } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { ScmApi } from '../../../core/scm/scm-api';
import { KANBAN_ONLY_RULES, SCM_RULES, ScmRule, ScmRules as Rules } from '../../../model/scm';

type RulesForm = Record<ScmRule, FormControl<boolean>>;

/**
 * Automatic transitions from forge events, one switch per rule (all off by default). Product Owners
 * and Scrum Masters edit; saving sends only the switched rules. A Scrum project does not see the
 * Kanban-only rules (the server refuses to turn them on there).
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiForm,
    TuiLabel,
    TuiSkeleton,
    TuiSwitch,
  ],
  selector: 'kn-scm-rules',
  styleUrl: './scm-rules.scss',
  templateUrl: './scm-rules.html',
})
export class ScmRules {
  private readonly api = inject(ScmApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly editable = input(false);
  readonly kanban = input(false);

  protected readonly rules = computed(() =>
    this.kanban() ? SCM_RULES : SCM_RULES.filter((rule) => !KANBAN_ONLY_RULES.includes(rule)),
  );
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly form = new FormGroup<RulesForm>(
    Object.fromEntries(
      SCM_RULES.map((rule) => [rule, new FormControl(false, { nonNullable: true })]),
    ) as RulesForm,
  );

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.load(projectId));
    });
    effect(() => {
      if (this.editable()) {
        this.form.enable({ emitEvent: false });
      } else {
        this.form.disable({ emitEvent: false });
      }
    });
  }

  protected load(projectId = this.projectId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.rules(projectId).subscribe({
      next: (rules) => {
        this.form.reset(rules);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected save(): void {
    if (!this.editable() || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api.updateRules(this.projectId(), this.changed()).subscribe({
      next: (rules) => {
        this.saving.set(false);
        this.form.reset(rules);
        this.notifications
          .open(this.transloco.translate('scm.rules.saved'), { appearance: 'positive' })
          .subscribe();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  /** Only the switched rules, so a rule changed meanwhile by someone else keeps its value. */
  private changed(): Partial<Rules> {
    return Object.fromEntries(
      SCM_RULES.filter((rule) => this.form.controls[rule].dirty).map((rule) => [
        rule,
        this.form.controls[rule].value,
      ]),
    );
  }
}
