// SPDX-License-Identifier: AGPL-3.0-only
import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { ColumnCategory } from '../../model/board-column';

/**
 * Names the backend seeds on every new board (`BoardColumnService.DEFAULT_NAMES`). They are stored
 * as plain text so they cannot be translated in place: they are matched at display time and shown
 * through the `board.state.<category>` keys. A column the user renamed keeps its own text.
 */
export const DEFAULT_COLUMN_NAMES: Readonly<Record<string, ColumnCategory>> = {
  'To do': 'TODO',
  'In progress': 'IN_PROGRESS',
  Done: 'DONE',
};

/** The text to show for a column: translated when it still has a seeded default name. */
export function columnDisplayName(transloco: TranslocoService, name: string): string {
  const category = DEFAULT_COLUMN_NAMES[name];
  return category ? transloco.translate(`board.state.${category}`) : name;
}

/** Impure on purpose: the result follows the active language, which is not an input. */
@Pipe({ name: 'columnName', pure: false })
export class ColumnNamePipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(name: string): string {
    return columnDisplayName(this.transloco, name);
  }
}
