// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDropdown,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiFiles,
  TuiSelect,
  TuiStepper,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { validationMessage } from '../../../core/form-error';
import { importMessage } from '../../../core/project/import-message';
import { ProjectImportApi } from '../../../core/project/project-import-api';
import { TeamChoice, injectTeamChoices } from '../../../core/team/team-choices';
import { PROJECT_KEY_PATTERN } from '../../../model/project';
import { ImportCounts, ProjectImportPreview } from '../../../model/project-import';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ImportPeople, ImportPeopleChoice } from './import-people/import-people';

/** Largest file the server takes by default (`KANOP_IMPORT_MAX_SIZE`); a larger one is refused there anyway. */
export const MAX_IMPORT_BYTES = 512 * 1024 * 1024;

const COUNTS: readonly (keyof ImportCounts)[] = [
  'releases',
  'sprints',
  'features',
  'actors',
  'stories',
  'tasks',
  'acceptanceTests',
  'docPages',
  'comments',
  'attachments',
];

type Field = 'pkey' | 'name';

/** Why a file was refused: its name, the translated reason and, for a file that was read, what the server found. */
interface UploadError {
  file: string;
  message: string;
  detail: string | null;
}

// Codes whose server message names the place in the file that is wrong.
const DETAILED = new Set(['IMPORT_CORRUPTED', 'IMPORT_INVALID']);

/**
 * Import of a project export in three steps: the file is uploaded and read (nothing is created), the importer
 * answers the preview (key, name, team, the Kanop user each person becomes), then the project is created and
 * opened. Leaving before the creation drops the uploaded file.
 */
@Component({
  imports: [
    ImportPeople,
    PageHeader,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiFiles,
    TuiForm,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiSelect,
    TuiStepper,
  ],
  selector: 'kn-project-import',
  styleUrl: './project-import.scss',
  templateUrl: './project-import.html',
})
export class ProjectImport {
  private readonly api = inject(ProjectImportApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly maxBytes = MAX_IMPORT_BYTES;
  protected readonly file = new FormControl<File | null>(null);
  protected readonly uploading = signal(false);
  protected readonly uploadError = signal<UploadError | null>(null);
  protected readonly preview = signal<ProjectImportPreview | null>(null);
  protected readonly step = computed(() => (this.preview() ? 1 : 0));
  protected readonly blocked = computed(() => (this.preview()?.errors.length ?? 0) > 0);
  protected readonly errors = computed(() =>
    (this.preview()?.errors ?? []).map((message) => importMessage(this.transloco, message)),
  );
  protected readonly warnings = computed(() =>
    (this.preview()?.warnings ?? []).map((message) => importMessage(this.transloco, message)),
  );
  protected readonly counts = computed(() => {
    const counts = this.preview()?.counts;
    return counts ? COUNTS.map((key) => ({ key, value: counts[key] })) : [];
  });

  protected readonly form = new FormGroup({
    pkey: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(10),
        Validators.pattern(PROJECT_KEY_PATTERN),
      ],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    team: new FormControl<TeamChoice>('new', { nonNullable: true }),
  });
  protected readonly people = signal<ImportPeopleChoice>({});
  protected readonly creating = signal(false);
  protected readonly submitted = signal(false);
  protected readonly keyTaken = signal(false);
  private created = false;
  private destroyed = false;

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  private readonly teams = injectTeamChoices();
  protected readonly teamChoices = this.teams.choices;
  protected readonly teamLabel = this.teams.label;
  protected readonly selectedTeam = computed(() => {
    this.values();
    return this.teams.team(this.form.controls.team.value);
  });
  protected readonly pkeyError = computed(() =>
    this.keyTaken() ? this.transloco.translate('errors.PROJECT_KEY_TAKEN') : this.error('pkey'),
  );
  protected readonly nameError = computed(() => this.error('name'));
  /** The key of the file when a new one is chosen and the file has pages: links written in them keep the old key. */
  protected readonly replacedKey = computed(() => {
    this.values();
    const preview = this.preview();
    const fileKey = preview?.project?.pkey;
    const key = this.form.controls.pkey.value;
    return fileKey && preview.counts.docPages > 0 && key && key !== fileKey ? fileKey : null;
  });

  constructor() {
    this.file.valueChanges.subscribe((file) => {
      if (file) {
        this.upload(file);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.drop();
    });
  }

  protected rejected(files: readonly File[]): void {
    this.file.setValue(null, { emitEvent: false });
    this.uploadError.set({
      file: files[0]?.name ?? '',
      message: this.transloco.translate('projects.import.rejected'),
      detail: null,
    });
  }

  protected uppercaseKey(): void {
    const control = this.form.controls.pkey;
    this.keyTaken.set(false);
    const upper = control.value.toUpperCase();
    if (upper !== control.value) {
      control.setValue(upper);
    }
  }

  /** Back to the first step: the uploaded file is dropped. */
  protected restart(): void {
    this.drop();
    this.preview.set(null);
    this.file.setValue(null, { emitEvent: false });
    this.uploadError.set(null);
  }

  protected cancel(): void {
    void this.router.navigate(['/projects']);
  }

  protected create(): void {
    const preview = this.preview();
    this.submitted.set(true);
    if (!preview || this.blocked() || this.form.invalid || this.creating()) {
      return;
    }
    const { pkey, name, team } = this.form.getRawValue();
    const people = this.people();
    this.creating.set(true);
    this.api
      .create(preview.importId, {
        pkey,
        name,
        ...(team === 'new' ? {} : { teamId: team }),
        users: preview.users.map((user) => ({
          fileUserId: user.fileUserId,
          userId: people[user.fileUserId]?.id ?? null,
        })),
      })
      .subscribe({
        next: (project) => {
          this.created = true;
          this.notifications
            .open(this.transloco.translate('projects.import.done', { name: project.name }), {
              appearance: 'positive',
            })
            .subscribe();
          void this.router.navigate(['/projects', project.pkey]);
        },
        error: (error: unknown) => {
          this.creating.set(false);
          const { code } = apiError(error);
          if (code === 'PROJECT_KEY_TAKEN') {
            this.keyTaken.set(true);
            return;
          }
          if (code === 'IMPORT_NOT_FOUND') {
            this.restart();
          }
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('projects.import.failed'),
            })
            .subscribe();
        },
      });
  }

  private upload(file: File): void {
    this.uploading.set(true);
    this.uploadError.set(null);
    this.api.upload(file).subscribe({
      next: (preview) => {
        this.uploading.set(false);
        // The page was left during the upload: nobody will answer this preview.
        if (this.destroyed) {
          this.api.cancel(preview.importId).subscribe({ error: () => undefined });
          return;
        }
        this.start(preview);
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.file.setValue(null, { emitEvent: false });
        const refusal = apiError(error);
        this.uploadError.set({
          file: file.name,
          message: errorMessage(this.transloco, refusal.code),
          detail: DETAILED.has(refusal.code) ? (refusal.message ?? null) : null,
        });
      },
    });
  }

  private start(preview: ProjectImportPreview): void {
    this.form.reset({
      pkey: preview.project?.pkey ?? '',
      name: preview.project?.name ?? '',
      team: 'new',
    });
    this.keyTaken.set(preview.keyTaken);
    this.submitted.set(preview.keyTaken);
    this.people.set(
      Object.fromEntries(preview.users.map((user) => [user.fileUserId, user.proposedUser])),
    );
    this.preview.set(preview);
  }

  // The server keeps one pending import per user and drops it after an hour; cancelling frees it at once.
  private drop(): void {
    const preview = this.preview();
    if (preview && !this.created) {
      this.api.cancel(preview.importId).subscribe({ error: () => undefined });
    }
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors, 'validation.projectKey')
      : null;
  }
}
