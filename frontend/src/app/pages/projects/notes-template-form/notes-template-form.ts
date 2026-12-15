// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { DiscardGuard } from '../../../core/discard-guard';
import { moveControl } from '../../../core/form-array';
import { focusFirstInvalid, restoreFocus } from '../../../core/focus';
import { validationMessage } from '../../../core/form-error';
import { NotesApi } from '../../../core/planning/notes-api';
import { STORY_TYPES, StoryType } from '../../../model/backlog';
import {
  NOTES_FORMATS,
  NOTES_LIMITS,
  NOTES_PLACEHOLDERS,
  NOTES_STORY_PLACEHOLDERS,
  NotesFormat,
  NotesTemplate,
  NotesTemplateRequest,
  NotesTemplateSection,
} from '../../../model/notes';
import { DropList } from '../../../shared/drop-list/drop-list';
import { TagField } from '../../../shared/tag-field/tag-field';

/** The "All types" choice of a section: a select option cannot be null. */
const ALL_TYPES = 'ALL';
type SectionType = StoryType | typeof ALL_TYPES;

type SectionRow = FormGroup<{
  header: FormControl<string>;
  footer: FormControl<string>;
  storyType: FormControl<SectionType>;
  tags: FormControl<string[]>;
  lineTemplate: FormControl<string>;
}>;

const DEFAULT_LINES: Readonly<Record<NotesFormat, string>> = {
  MARKDOWN: '- [{story.ref}]({story.url}) {story.name}',
  HTML: '<li><a href="{story.url}">{story.ref}</a> {story.name}</li>',
};

function sectionRow(section?: NotesTemplateSection, format: NotesFormat = 'MARKDOWN'): SectionRow {
  const text = () => Validators.maxLength(NOTES_LIMITS.sectionText);
  return new FormGroup({
    header: new FormControl(section?.header ?? '', { nonNullable: true, validators: [text()] }),
    footer: new FormControl(section?.footer ?? '', { nonNullable: true, validators: [text()] }),
    storyType: new FormControl<SectionType>(section?.storyType ?? ALL_TYPES, { nonNullable: true }),
    tags: new FormControl<string[]>(section?.tags ?? [], { nonNullable: true }),
    lineTemplate: new FormControl(section?.lineTemplate ?? DEFAULT_LINES[format], {
      nonNullable: true,
      validators: [Validators.required, text()],
    }),
  });
}

/**
 * The request of a notes template form. Header and footer texts are kept as typed (their line
 * breaks and spaces shape the notes); empty ones are sent as null.
 */
export function notesTemplateRequest(value: {
  name: string;
  format: NotesFormat;
  header: string;
  footer: string;
  sections: {
    header: string;
    footer: string;
    storyType: SectionType;
    tags: string[];
    lineTemplate: string;
  }[];
}): NotesTemplateRequest {
  return {
    name: value.name.trim(),
    format: value.format,
    header: value.header || null,
    footer: value.footer || null,
    sections: value.sections.map((section) => ({
      header: section.header || null,
      footer: section.footer || null,
      storyType: section.storyType === ALL_TYPES ? null : section.storyType,
      tags: section.tags,
      lineTemplate: section.lineTemplate,
    })),
  };
}

/**
 * Editor of one notes template: format, header and footer, and the ordered sections (drag by the
 * grip or move with the up / down buttons). Saving sends the whole list.
 */
@Component({
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    DropList,
    ReactiveFormsModule,
    TagField,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiIcon,
    TuiInput,
    TuiLabel,
    TuiSelect,
    TuiTextarea,
  ],
  selector: 'kn-notes-template-form',
  styleUrl: './notes-template-form.scss',
  templateUrl: './notes-template-form.html',
})
export class NotesTemplateForm {
  private readonly api = inject(NotesApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly projectId = input.required<number>();
  /** Null for a new template. */
  readonly template = input<NotesTemplate | null>(null);
  readonly saved = output<NotesTemplate>();
  readonly cancelled = output<void>();

  protected readonly formats = NOTES_FORMATS;
  protected readonly types: SectionType[] = [ALL_TYPES, ...STORY_TYPES];
  protected readonly limits = NOTES_LIMITS;
  protected readonly placeholders = NOTES_PLACEHOLDERS.join(' ');
  protected readonly storyPlaceholders = NOTES_STORY_PLACEHOLDERS.join(' ');
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);
  protected readonly announcement = signal('');
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(NOTES_LIMITS.name)],
    }),
    format: new FormControl<NotesFormat>('MARKDOWN', { nonNullable: true }),
    header: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(NOTES_LIMITS.text)],
    }),
    footer: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(NOTES_LIMITS.text)],
    }),
    sections: new FormArray<SectionRow>([]),
  });
  protected readonly sections = this.form.controls.sections;
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly formatLabel = computed(() => {
    this.translation();
    return (format: NotesFormat): string => this.transloco.translate(`notes.format.${format}`);
  });
  protected readonly typeLabel = computed(() => {
    this.translation();
    return (type: SectionType): string =>
      this.transloco.translate(type === ALL_TYPES ? 'notes.allTypes' : `backlog.type.${type}`);
  });
  protected readonly nameError = computed(() => {
    this.values();
    if (this.nameTaken()) {
      return this.transloco.translate('errors.NOTES_TEMPLATE_NAME_TAKEN');
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.name.errors)
      : null;
  });

  constructor() {
    effect(() => this.reset(this.template()));
  }

  protected fieldError(field: 'header' | 'footer'): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[field].errors)
      : null;
  }

  protected sectionError(
    row: SectionRow,
    field: 'header' | 'footer' | 'lineTemplate',
  ): string | null {
    this.values();
    return this.submitted() ? validationMessage(this.transloco, row.controls[field].errors) : null;
  }

  /** Cancel asks before throwing away edits or a reorder, as the story templates do. */
  protected cancel(): void {
    const guard = new DiscardGuard(this.dialogs, this.transloco);
    guard.watch(() => this.form.dirty);
    guard.subscribe((discard) => {
      if (discard) {
        this.cancelled.emit();
      }
    });
  }

  protected addSection(): void {
    if (this.sections.length < NOTES_LIMITS.sections) {
      this.sections.push(sectionRow(undefined, this.form.controls.format.value));
      this.form.markAsDirty();
      this.focus(`kn-notes-template-section-${this.sections.length - 1}-type`);
    }
  }

  protected removeSection(index: number): void {
    this.sections.removeAt(index);
    this.form.markAsDirty();
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  /**
   * Keyboard alternative to the drag: up / down by one row, announced. The focus follows the
   * moved section, on a button it can still use.
   */
  protected moveBy(from: number, step: -1 | 1): void {
    const to = from + step;
    if (!this.move(from, to)) {
      return;
    }
    const last = this.sections.length - 1;
    const direction = (to === 0 && step < 0) || (to === last && step > 0) ? -step : step;
    this.focus(`kn-notes-template-section-${to}-${direction < 0 ? 'up' : 'down'}`);
  }

  protected move(from: number, to: number): boolean {
    if (!moveControl(this.sections, from, to)) {
      return false;
    }
    this.announcement.set(
      this.transloco.translate('notes.templates.sectionMoved', {
        from: from + 1,
        position: to + 1,
        total: this.sections.length,
      }),
    );
    return true;
  }

  private focus(testId: string): void {
    restoreFocus(this.injector, this.host, [testId]);
  }

  protected clearNameTaken(): void {
    this.nameTaken.set(false);
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      focusFirstInvalid(this.injector, this.host);
    }
    if (this.form.invalid || this.saving()) {
      return;
    }
    const request = notesTemplateRequest(this.form.getRawValue());
    const template = this.template();
    const call: Observable<NotesTemplate> = template
      ? this.api.update(this.projectId(), template.id, request)
      : this.api.create(this.projectId(), request);
    this.saving.set(true);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.notifications
          .open(this.transloco.translate('notes.templates.saved'), { appearance: 'positive' })
          .subscribe();
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (code === 'NOTES_TEMPLATE_NAME_TAKEN') {
          this.nameTaken.set(true);
          focusFirstInvalid(this.injector, this.host, 'kn-notes-template-name-input');
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  private reset(template: NotesTemplate | null): void {
    this.sections.clear({ emitEvent: false });
    // A new template starts with one section listing every done story.
    const sections = template?.sections ?? [undefined];
    for (const section of sections) {
      this.sections.push(sectionRow(section, template?.format), { emitEvent: false });
    }
    this.form.reset({
      name: template?.name ?? '',
      format: template?.format ?? 'MARKDOWN',
      header: template?.header ?? '',
      footer: template?.footer ?? '',
      sections: this.sections.getRawValue(),
    });
    this.submitted.set(false);
    this.nameTaken.set(false);
  }
}
