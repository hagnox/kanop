// SPDX-License-Identifier: AGPL-3.0-only
import {
  ElementRef,
  Injector,
  Signal,
  WritableSignal,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { TuiFileLike } from '@taiga-ui/kit';
import { Observable } from 'rxjs';
import { KanopEvent } from '../../model/event';
import { apiError, errorMessage } from '../api-error';
import { confirmAction } from '../confirm';
import { chosenFile } from './chosen-file';

/** What a list of attached files needs to know of each file. */
export interface ListedFile {
  readonly id: number;
  readonly name: string;
}

export type AttachmentListState = 'loading' | 'failed' | 'ready';

export interface AttachmentListConfig<T extends ListedFile> {
  /** Prefix of the panel's keys `deleteTitle`, `deleteConfirm`, `delete`, `deleted`, `deleteFailed`, `added`, `addFailed`. */
  readonly keys: string;
  /** Codes of a file the server refused, shown under the file field rather than as a notification. */
  readonly uploadErrors: ReadonlySet<string>;
  /** The code of a file already deleted by someone else. */
  readonly notFound: string;
  /** The message of a file the file field refused before sending it. */
  readonly refused: (check: 'type' | 'size') => string;
  /** The panel's list; a model when the page also reads it. */
  readonly items?: WritableSignal<readonly T[]>;
  /** Sends the chosen file, or null when there is nowhere to send it yet. */
  readonly add: (file: File) => Observable<T> | null;
  /** Deletes the file, or null when there is nowhere to delete it yet. */
  readonly delete: (item: T) => Observable<unknown> | null;
  /** The file belongs to what the panel shows now (an upload or an event may be for another item). */
  readonly shows: (item: T) => boolean;
  /** The element that takes the focus after a delete: the next row's, else a fallback when `next` is null. */
  readonly focusAfterDelete: (host: HTMLElement, next: number | null) => HTMLElement | null;
  /** Called after the number of listed files changed. */
  readonly countChanged?: (count: number) => void;
  /** Called after this person added or deleted a file here. */
  readonly changedHere?: () => void;
}

/** The list with the file added at the end, or replacing the listed one of the same id. */
export function withAttachment<T extends ListedFile>(list: readonly T[], item: T): readonly T[] {
  return list.some((known) => known.id === item.id)
    ? list.map((known) => (known.id === item.id ? item : known))
    : [...list, item];
}

/**
 * The state and flows of a panel of attached files: loading, upload through a Taiga file field,
 * delete after a confirmation with the focus moved to the next row, live events and the
 * notifications. Each panel brings its API calls, keys and row template. Call it in an injection
 * context (a component's field initializer).
 */
export class AttachmentList<T extends ListedFile> {
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly config: AttachmentListConfig<T>;

  readonly items: WritableSignal<readonly T[]>;
  readonly state = signal<AttachmentListState>('loading');
  readonly control = new FormControl<File | null>(null);
  readonly uploading = signal<TuiFileLike | null>(null);
  readonly deleting = signal<number | null>(null);
  private readonly serverError = signal<string | null>(null);
  private readonly chosen = chosenFile(this.control);

  /** The message under the file field: the client's refusal, else the server's. */
  readonly error: Signal<string | null> = computed(() => {
    const refused = this.chosen.refused();
    return refused ? this.config.refused(refused) : this.serverError();
  });

  constructor(config: AttachmentListConfig<T>) {
    this.config = config;
    this.items = config.items ?? signal<readonly T[]>([]);
    effect(() => {
      const file = this.chosen.file();
      if (file) {
        untracked(() => this.upload(file));
      }
    });
    this.control.valueChanges.subscribe(() => this.serverError.set(null));
  }

  /** Lists the files; `current` tells whether the answer still belongs to what the panel shows. */
  load(request: Observable<readonly T[]>, current: () => boolean): void {
    this.state.set('loading');
    request.subscribe({
      next: (items) => {
        if (current()) {
          this.items.set(items);
          this.state.set('ready');
          this.config.countChanged?.(items.length);
        }
      },
      error: () => {
        if (current()) {
          this.state.set('failed');
        }
      },
    });
  }

  /** Follows another person's change; `reload` lists the files again after a lost connection. */
  onEvent(event: KanopEvent, reload: () => void): void {
    if (event.type === 'reset') {
      reload();
      return;
    }
    if (event.id === null) {
      return;
    }
    if (event.change === 'deleted') {
      this.drop(event.id);
      return;
    }
    const item = event.item as T | null;
    if (item && this.config.shows(item)) {
      this.keep(item);
    }
  }

  keep(item: T): void {
    this.update(withAttachment(this.items(), item));
  }

  drop(id: number): void {
    this.update(this.items().filter((known) => known.id !== id));
  }

  remove(item: T): void {
    const request = this.config.delete(item);
    if (request === null || this.deleting() !== null) {
      return;
    }
    const { keys } = this.config;
    const params = { name: item.name };
    confirmAction(
      this.dialogs,
      this.transloco,
      `${keys}.deleteTitle`,
      `${keys}.deleteConfirm`,
      params,
      `${keys}.delete`,
      'primary-destructive',
    ).subscribe(() => {
      this.deleting.set(item.id);
      this.serverError.set(null);
      request.subscribe({
        next: () => {
          this.deleting.set(null);
          const next = this.neighbour(item.id);
          this.drop(item.id);
          this.focusAfterDelete(next);
          this.config.changedHere?.();
          this.notify(`${keys}.deleted`, params);
        },
        error: (error: unknown) => {
          this.deleting.set(null);
          const { code } = apiError(error);
          if (code === this.config.notFound) {
            this.drop(item.id);
          }
          this.failed(code, `${keys}.deleteFailed`);
        },
      });
    });
  }

  private upload(file: File): void {
    if (this.uploading()) {
      return;
    }
    const request = this.config.add(file);
    if (request === null) {
      return;
    }
    const { keys } = this.config;
    this.uploading.set({ name: file.name, size: file.size });
    this.control.disable({ emitEvent: false });
    request.subscribe({
      next: (item) => {
        this.uploading.set(null);
        this.control.enable({ emitEvent: false });
        this.control.reset(null);
        if (this.config.shows(item)) {
          this.keep(item);
        }
        this.config.changedHere?.();
        this.notify(`${keys}.added`, { name: item.name });
      },
      error: (error: unknown) => {
        this.uploading.set(null);
        this.control.enable({ emitEvent: false });
        this.control.reset(null);
        const { code } = apiError(error);
        if (this.config.uploadErrors.has(code)) {
          this.serverError.set(errorMessage(this.transloco, code));
          return;
        }
        this.failed(code, `${keys}.addFailed`);
      },
    });
  }

  private update(list: readonly T[]): void {
    const before = this.items().length;
    this.items.set(list);
    if (list.length !== before) {
      this.config.countChanged?.(list.length);
    }
  }

  /** The file listed after the given one, else the one before it. */
  private neighbour(id: number): number | null {
    const list = this.items();
    const index = list.findIndex((known) => known.id === id);
    return (list[index + 1] ?? list[index - 1])?.id ?? null;
  }

  /** The deleted row took the focus with it. */
  private focusAfterDelete(next: number | null): void {
    afterNextRender(() => this.config.focusAfterDelete(this.host.nativeElement, next)?.focus(), {
      injector: this.injector,
    });
  }

  private notify(key: string, params: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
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
