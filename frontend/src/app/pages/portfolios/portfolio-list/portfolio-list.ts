// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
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
import { Portfolio } from '../../../model/portfolio';
import { PortfolioApi } from '../../../core/portfolio/portfolio-api';
import { PageHeader } from '../../../shared/page-header/page-header';
import { openPortfolioForm } from '../portfolio-form';

/** The portfolios the user is a member of. */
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
  selector: 'kn-portfolio-list',
  styleUrl: './portfolio-list.scss',
  templateUrl: './portfolio-list.html',
})
export class PortfolioList {
  private readonly api = inject(PortfolioApi);
  private readonly router = inject(Router);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly notifications = inject(TuiNotificationService);

  protected readonly portfolios = signal<Portfolio[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly placeholders = [1, 2, 3];

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list().subscribe({
      next: (portfolios) => {
        this.portfolios.set([...portfolios].sort((a, b) => a.name.localeCompare(b.name)));
        this.loading.set(false);
      },
      error: () => {
        this.portfolios.set([]);
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected openCreate(): void {
    openPortfolioForm(this.dialogs, this.transloco, null).subscribe((portfolio) => {
      this.notifications
        .open(this.transloco.translate('portfolios.create.done', { key: portfolio.fkey }), {
          appearance: 'positive',
        })
        .subscribe();
      void this.router.navigate(['/portfolios', portfolio.id]);
    });
  }
}
