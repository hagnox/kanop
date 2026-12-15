// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiError,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiFiles } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { chosenFile } from '../../../core/files/chosen-file';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';

/** Same limits as the backend (`PhotoSanitizer`); the server checks the bytes, these only spare a round trip. */
export const PHOTO_ACCEPT = 'image/png,image/jpeg';
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/** Codes of a refused photo, shown under the file field rather than as a notification. */
const PHOTO_ERRORS = new Set(['PHOTO_TOO_LARGE', 'UNSUPPORTED_PHOTO_TYPE', 'INVALID_PHOTO']);

/** Profile photo (legacy profile dialog avatar): choose a file, preview, save; or remove. */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiError,
    TuiFiles,
    TuiHeader,
    TuiTitle,
    UserAvatar,
  ],
  selector: 'kn-profile-photo',
  styleUrl: './profile-photo.scss',
  templateUrl: './profile-photo.html',
})
export class ProfilePhoto {
  private readonly auth = inject(Auth);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly accept = PHOTO_ACCEPT;
  protected readonly maxFileSize = PHOTO_MAX_BYTES;
  protected readonly user = this.auth.me;
  protected readonly control = new FormControl<File | null>(null);
  protected readonly saving = signal(false);
  protected readonly removing = signal(false);
  private readonly serverError = signal<string | null>(null);

  private readonly chosen = chosenFile(this.control);
  /** The chosen file when it passed the client checks. */
  protected readonly pending = this.chosen.file;
  protected readonly preview = this.chosen.preview;
  protected readonly error = computed(() => {
    const refused = this.chosen.refused();
    return refused
      ? this.transloco.translate(`profile.photo.errors.${refused}`)
      : this.serverError();
  });

  constructor() {
    this.control.valueChanges.subscribe(() => this.serverError.set(null));
  }

  protected save(): void {
    const file = this.pending();
    if (!file || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.auth.uploadPhoto(file).subscribe({
      next: () => {
        this.saving.set(false);
        this.control.reset(null);
        this.notify('profile.photo.saved');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (PHOTO_ERRORS.has(code)) {
          this.serverError.set(errorMessage(this.transloco, code));
          return;
        }
        this.failed(code, 'profile.photo.saveFailed');
      },
    });
  }

  protected cancel(): void {
    this.control.reset(null);
  }

  protected remove(): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'profile.photo.removeTitle',
      'profile.photo.removeConfirm',
      undefined,
      'profile.photo.remove',
      'primary-destructive',
    ).subscribe(() => {
      this.removing.set(true);
      this.auth.deletePhoto().subscribe({
        next: () => {
          this.removing.set(false);
          this.notify('profile.photo.removed');
        },
        error: (error: unknown) => {
          this.removing.set(false);
          this.failed(apiError(error).code, 'profile.photo.removeFailed');
        },
      });
    });
  }

  private notify(key: string): void {
    this.notifications.open(this.transloco.translate(key), { appearance: 'positive' }).subscribe();
  }

  private failed(code: string, labelKey: string): void {
    this.notifications
      .open(errorMessage(this.transloco, code), {
        appearance: 'negative',
        label: this.transloco.translate(labelKey),
      })
      .subscribe();
  }
}
