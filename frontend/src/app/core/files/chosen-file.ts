// SPDX-License-Identifier: AGPL-3.0-only
import { Signal, computed, effect, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { TUI_FORMAT_ERROR, TUI_SIZE_ERROR } from '@taiga-ui/kit';
import { map, merge } from 'rxjs';

/** The file picked in a Taiga file input (`input[tuiInputFiles]`) before it is uploaded. */
export interface ChosenFile {
  /** The chosen file when it passed the client checks (`accept`, `maxFileSize`). */
  readonly file: Signal<File | null>;
  /** Object URL of `file` for an `<img>` preview, revoked when the file changes. */
  readonly preview: Signal<string | null>;
  /** The client check that refused the chosen file. */
  readonly refused: Signal<'type' | 'size' | null>;
}

/** Follows the control of a Taiga file input; call it in an injection context. */
export function chosenFile(control: FormControl<File | null>): ChosenFile {
  const state = toSignal(
    merge(control.valueChanges, control.statusChanges).pipe(
      map(() => ({ file: control.value, errors: control.errors })),
    ),
    { initialValue: { file: null, errors: null } },
  );
  const file = computed(() => {
    const { file, errors } = state();
    return file && !errors ? file : null;
  });
  const preview = signal<string | null>(null);
  effect((onCleanup) => {
    const current = file();
    if (!current) {
      preview.set(null);
      return;
    }
    const url = URL.createObjectURL(current);
    preview.set(url);
    onCleanup(() => URL.revokeObjectURL(url));
  });
  const refused = computed(() => {
    const { errors } = state();
    return errors?.[TUI_FORMAT_ERROR] ? 'type' : errors?.[TUI_SIZE_ERROR] ? 'size' : null;
  });
  return { file, preview: preview.asReadonly(), refused };
}
