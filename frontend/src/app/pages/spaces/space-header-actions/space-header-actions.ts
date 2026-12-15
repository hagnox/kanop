// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiNotificationService,
} from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { filter, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { discardGuardOptions } from '../../../core/discard-guard';
import { DocSpaceApi } from '../../../core/docs/doc-space-api';
import {
  DocTitleData,
  DocTitleDialog,
} from '../../projects/project-docs/doc-title-dialog/doc-title-dialog';
import { SpaceContext } from '../space-context';
import { DOC_SPACE_NAME_MAX } from '../space-create-dialog/space-create-dialog';
import { SpaceMembersData, SpaceMembersDialog } from '../space-members-dialog/space-members-dialog';

const NAME_DIALOG = new PolymorpheusComponent(DocTitleDialog);
const MEMBERS_DIALOG = new PolymorpheusComponent(SpaceMembersDialog);

/** The space's own actions in the docs header: its members, and renaming or deleting it. */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiDataList, TuiDropdown],
  selector: 'kn-space-header-actions',
  styleUrl: './space-header-actions.scss',
  templateUrl: './space-header-actions.html',
})
export class SpaceHeaderActions {
  private readonly api = inject(DocSpaceApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  protected readonly context = inject(SpaceContext);
  protected readonly menuOpen = signal(false);

  protected openMembers(): void {
    const space = this.context.space();
    if (!space) {
      return;
    }
    this.dialogs
      .open(MEMBERS_DIALOG, {
        label: this.transloco.translate('spaces.members.open'),
        size: 'l',
        data: { space, canManage: this.context.canManage() } satisfies SpaceMembersData,
      })
      .subscribe({ complete: () => this.context.refresh() });
  }

  protected rename(): void {
    this.menuOpen.set(false);
    const space = this.context.space();
    if (!space) {
      return;
    }
    this.dialogs
      .open<string>(NAME_DIALOG, {
        label: this.transloco.translate('spaces.rename.title'),
        size: 's',
        data: {
          title: space.name,
          submitKey: 'spaces.rename.submit',
          labelKey: 'spaces.create.name',
          max: DOC_SPACE_NAME_MAX,
        } satisfies DocTitleData,
        ...discardGuardOptions(this.dialogs, this.transloco),
      })
      .pipe(
        filter((name) => name !== space.name),
        switchMap((name) => this.api.rename(space.id, name)),
      )
      .subscribe({
        next: (renamed) => {
          this.context.update({ ...renamed, role: space.role });
          this.notify('spaces.rename.done', { name: renamed.name });
        },
        error: (error: unknown) => this.fail('spaces.rename.failed', error),
      });
  }

  protected delete(): void {
    this.menuOpen.set(false);
    const space = this.context.space();
    if (!space) {
      return;
    }
    const params = { name: space.name };
    confirmAction(
      this.dialogs,
      this.transloco,
      'spaces.delete.title',
      'spaces.delete.content',
      params,
      'spaces.delete.confirm',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.delete(space.id)))
      .subscribe({
        next: () => {
          this.notify('spaces.delete.done', params);
          void this.router.navigate(['/spaces']);
        },
        error: (error: unknown) => this.fail('spaces.delete.failed', error),
      });
  }

  private notify(key: string, params: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  private fail(labelKey: string, error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), {
        appearance: 'negative',
        label: this.transloco.translate(labelKey),
      })
      .subscribe();
  }
}
