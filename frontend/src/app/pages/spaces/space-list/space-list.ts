// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiIcon,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Auth } from '../../../core/auth/auth';
import { discardGuardOptions } from '../../../core/discard-guard';
import { DocSpaceApi } from '../../../core/docs/doc-space-api';
import { spaceHome } from '../../../core/docs/space-path';
import { DocSpace } from '../../../model/doc-space';
import { PageHeader } from '../../../shared/page-header/page-header';
import { SpaceCreateDialog } from '../space-create-dialog/space-create-dialog';

/** The documentation spaces of the user (all of them for an administrator). */
@Component({
  imports: [
    PageHeader,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-space-list',
  styleUrl: './space-list.scss',
  templateUrl: './space-list.html',
})
export class SpaceList {
  private readonly api = inject(DocSpaceApi);
  private readonly router = inject(Router);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly auth = inject(Auth);
  private readonly notifications = inject(TuiNotificationService);

  protected readonly spaces = signal<DocSpace[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly placeholders = [1, 2, 3];
  protected readonly canCreate = computed(() => this.auth.me()?.admin ?? false);
  protected readonly home = spaceHome;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list().subscribe({
      next: (spaces) => {
        this.spaces.set([...spaces].sort((a, b) => a.name.localeCompare(b.name)));
        this.loading.set(false);
      },
      error: () => {
        this.spaces.set([]);
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected openCreate(): void {
    this.dialogs
      .open<DocSpace>(new PolymorpheusComponent(SpaceCreateDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('spaces.create.title'),
        size: 's',
      })
      .subscribe((space) => {
        this.notifications
          .open(this.transloco.translate('spaces.create.done', { name: space.name }), {
            appearance: 'positive',
          })
          .subscribe();
        void this.router.navigate(spaceHome(space.key));
      });
  }
}
