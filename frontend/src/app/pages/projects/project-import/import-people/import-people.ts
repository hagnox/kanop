// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, model, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiButton } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { ImportFileUser } from '../../../../model/project-import';
import { UserSummary } from '../../../../model/project';
import { userLabel } from '../../../../model/user';
import { UserSearch } from '../../../../shared/user-search/user-search';

/** The Kanop user each person of the file becomes, by file user id; a person without one is nobody. */
export type ImportPeopleChoice = Readonly<Record<number, UserSummary | null>>;

/**
 * One row per person of an imported file: who they were there, and the Kanop user the importer picks. A chosen
 * user (the proposal included) is shown with a way to change it, kept until another user or nobody is picked; a
 * person without one gets the user search.
 */
@Component({
  imports: [TranslocoPipe, TuiBadge, TuiButton, TuiTable, UserSearch],
  selector: 'kn-import-people',
  styleUrl: './import-people.scss',
  templateUrl: './import-people.html',
})
export class ImportPeople {
  readonly users = input.required<readonly ImportFileUser[]>();
  readonly choice = model.required<ImportPeopleChoice>();

  protected readonly columns = ['person', 'roles', 'user'];
  protected readonly label = userLabel;

  protected name(user: ImportFileUser): string {
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
    return name || user.username;
  }

  /** People whose chosen user is being replaced: the choice stays until another user or nobody is picked. */
  protected readonly changing = signal<ReadonlySet<number>>(new Set());

  protected isChanging(user: ImportFileUser): boolean {
    return this.changing().has(user.fileUserId);
  }

  protected change(user: ImportFileUser, on: boolean): void {
    this.changing.update((ids) => {
      const next = new Set(ids);
      if (on) {
        next.add(user.fileUserId);
      } else {
        next.delete(user.fileUserId);
      }
      return next;
    });
  }

  protected chosen(user: ImportFileUser): UserSummary | null {
    return this.choice()[user.fileUserId] ?? null;
  }

  protected choose(user: ImportFileUser, picked: UserSummary | null): void {
    // The search answers null while the user types; only "Nobody" clears a choice.
    if (picked === null) {
      return;
    }
    this.choice.update((choice) => ({ ...choice, [user.fileUserId]: picked }));
    this.change(user, false);
  }

  protected nobody(user: ImportFileUser): void {
    this.choice.update((choice) => ({ ...choice, [user.fileUserId]: null }));
    this.change(user, false);
  }
}
