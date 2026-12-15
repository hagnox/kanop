// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiDropdown, TuiError, TuiInput, TuiLabel } from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSelect,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { catchError, of, startWith, switchMap } from 'rxjs';
import { validationMessage } from '../../../core/form-error';
import { ProjectContext } from '../../../core/project/project-context';
import { ReleaseApi } from '../../../core/planning/release-api';
import { COLOR_PATTERN, FEATURE_TYPES, Feature, FeatureType } from '../../../model/backlog';
import { Release } from '../../../model/planning';
import { TagField } from '../../../shared/tag-field/tag-field';
import { ColorPicker } from '../../../shared/color-picker/color-picker';
import { COLOR_NAMES, COLOR_PALETTE } from '../../../core/color/color-palette';

export function featureFormGroup(feature: Feature | null) {
  return new FormGroup({
    name: new FormControl(feature?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    description: new FormControl(feature?.description ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    notes: new FormControl(feature?.notes ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(5000)],
    }),
    color: new FormControl(feature?.color ?? COLOR_PALETTE[0], {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(COLOR_PATTERN)],
    }),
    businessValue: new FormControl<number | null>(feature?.businessValue ?? null, [
      Validators.min(0),
    ]),
    releaseId: new FormControl<number | null>(feature?.releaseId ?? null),
    type: new FormControl<FeatureType>(feature?.type ?? 'FUNCTIONAL', { nonNullable: true }),
    tags: new FormControl<string[]>(feature?.tags ?? [], { nonNullable: true }),
  });
}

export type FeatureFormGroup = ReturnType<typeof featureFormGroup>;

/** The form fields of a feature, as the form holds them. */
export function featureFormValue(feature: Feature) {
  return {
    name: feature.name,
    description: feature.description ?? '',
    notes: feature.notes ?? '',
    color: feature.color,
    businessValue: feature.businessValue,
    releaseId: feature.releaseId,
    type: feature.type,
    tags: feature.tags ?? [],
  };
}

/** Resets a feature form to the saved values of a feature. */
export function resetFeatureForm(form: FeatureFormGroup, feature: Feature): void {
  form.reset(featureFormValue(feature));
}

type Field = 'name' | 'description' | 'notes' | 'color';

/** Feature fields shared by the creation dialog and the feature details panel. */
@Component({
  imports: [
    ColorPicker,
    ReactiveFormsModule,
    TagField,
    TranslocoPipe,
    TuiAutoFocus,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiSelect,
    TuiTextarea,
  ],
  selector: 'kn-feature-form',
  templateUrl: './feature-form.html',
  styleUrl: './feature-form.scss',
})
export class FeatureForm {
  private readonly transloco = inject(TranslocoService);
  private readonly releaseApi = inject(ReleaseApi);
  protected readonly project = inject(ProjectContext);

  readonly form = input.required<FeatureFormGroup>();
  readonly projectId = input.required<number>();
  readonly feature = input<Feature | null>(null);
  readonly editable = input(true);
  readonly submitted = input(false);
  readonly nameTaken = input(false);
  readonly autoFocus = input(false);
  /** Prefix of the field test ids and the form id (`kn-feature-dialog` → `kn-feature-dialog-form`). */
  readonly prefix = input.required<string>();
  readonly submitForm = output<void>();
  readonly nameEdited = output<void>();

  protected readonly types = FEATURE_TYPES;
  private readonly releases = toSignal(
    toObservable(this.projectId).pipe(
      switchMap((id) =>
        this.project.isKanban()
          ? of([] as Release[])
          : this.releaseApi.list(id).pipe(catchError(() => of([] as Release[]))),
      ),
    ),
    { initialValue: [] as Release[] },
  );
  protected readonly releaseIds = computed(() => this.releases().map((release) => release.id));
  protected readonly releaseLabel = (id: number): string =>
    this.releases().find((release) => release.id === id)?.name ?? `#${id}`;
  protected readonly typeLabel = (type: FeatureType): string =>
    this.transloco.translate(`backlog.featureType.${type}`);

  private readonly changes = toSignal(
    toObservable(this.form).pipe(switchMap((form) => form.valueChanges.pipe(startWith(null)))),
  );
  protected readonly colorName = computed(() => {
    this.changes();
    const name = COLOR_NAMES[this.form().controls.color.value.toLowerCase()];
    return name ? this.transloco.translate(`common.colorNames.${name}`) : '';
  });
  protected readonly nameError = computed(() =>
    this.nameTaken() ? this.transloco.translate('errors.FEATURE_NAME_TAKEN') : this.error('name'),
  );
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly notesError = computed(() => this.error('notes'));
  protected readonly colorError = computed(() => this.error('color'));

  protected tid(part: string): string {
    return `${this.prefix()}-${part}`;
  }

  private error(name: Field): string | null {
    this.changes();
    return this.submitted()
      ? validationMessage(
          this.transloco,
          this.form().controls[name].errors,
          name === 'color' ? 'validation.color' : undefined,
        )
      : null;
  }
}
