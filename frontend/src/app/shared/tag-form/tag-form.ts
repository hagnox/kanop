// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiSwitch, TuiTextarea } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../core/api-error';
import { TagApi } from '../../core/backlog/tag-api';
import { TAG_PALETTE } from '../../core/color/tag-palette';
import { DiscardGuard } from '../../core/discard-guard';
import { validationMessage } from '../../core/form-error';
import { MAX_TAG_DESCRIPTION_LENGTH, MAX_TAG_NAME_LENGTH, Tag, TagRequest } from '../../model/tag';
import { ColorPicker } from '../color-picker/color-picker';

/** Editor of one catalogue tag: name, colour of the palette, description, archived. */
@Component({
  imports: [
    ColorPicker,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
    TuiSwitch,
    TuiTextarea,
  ],
  selector: 'kn-tag-form',
  templateUrl: './tag-form.html',
  styleUrl: './tag-form.scss',
})
export class TagForm {
  private readonly api = inject(TagApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  /** Null for a global tag. */
  readonly projectId = input.required<number | null>();
  /** Null for a new tag. */
  readonly tag = input<Tag | null>(null);
  readonly saved = output<Tag>();
  readonly cancelled = output<void>();

  protected readonly palette = TAG_PALETTE;
  protected readonly maxName = MAX_TAG_NAME_LENGTH;
  protected readonly maxDescription = MAX_TAG_DESCRIPTION_LENGTH;
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(MAX_TAG_NAME_LENGTH),
      ],
    }),
    color: new FormControl(TAG_PALETTE[0].value, { nonNullable: true }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(MAX_TAG_DESCRIPTION_LENGTH)],
    }),
    archived: new FormControl(false, { nonNullable: true }),
  });
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly nameError = computed(() => {
    this.values();
    if (this.nameTaken()) {
      return this.transloco.translate(
        this.projectId() === null ? 'errors.TAG_NAME_TAKEN' : 'tags.catalog.nameTakenProject',
      );
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.name.errors, 'validation.required')
      : null;
  });
  protected readonly descriptionError = computed(() => {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.description.errors)
      : null;
  });

  constructor() {
    // The catalogue hands a new object for the same tag after every reload (another tag deleted,
    // say): only another tag may reset what is being typed.
    const tagId = computed(() => this.tag()?.id ?? null);
    effect(() => {
      tagId();
      const tag = untracked(this.tag);
      this.form.reset({
        name: tag?.name ?? '',
        color: tag?.color ?? TAG_PALETTE[0].value,
        description: tag?.description ?? '',
        archived: tag?.archived ?? false,
      });
    });
  }

  protected clearNameTaken(): void {
    this.nameTaken.set(false);
  }

  /** Cancel asks before throwing away edits, as the other settings editors do. */
  protected cancel(): void {
    const guard = new DiscardGuard(this.dialogs, this.transloco);
    guard.watch(() => this.form.dirty);
    guard.subscribe((discard) => {
      if (discard) {
        this.cancelled.emit();
      }
    });
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) {
      return;
    }
    const value = this.form.getRawValue();
    const request: TagRequest = {
      name: value.name.trim(),
      color: value.color,
      description: value.description.trim() || null,
      archived: value.archived,
    };
    const tag = this.tag();
    const call = tag
      ? this.api.update(this.projectId(), tag.id, request)
      : this.api.create(this.projectId(), request);
    this.saving.set(true);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.notifications
          .open(this.transloco.translate('tags.catalog.saved', { name: saved.name }), {
            appearance: 'positive',
          })
          .subscribe();
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (code === 'TAG_NAME_TAKEN') {
          this.nameTaken.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }
}
