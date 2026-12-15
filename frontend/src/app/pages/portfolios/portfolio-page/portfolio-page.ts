// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiIcon,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { map, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { PortfolioApi } from '../../../core/portfolio/portfolio-api';
import { TranslatedTitleStrategy } from '../../../core/title/translated-title-strategy';
import { Portfolio, PortfolioRole } from '../../../model/portfolio';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PortfolioAlignment } from '../portfolio-alignment/portfolio-alignment';
import { openPortfolioForm } from '../portfolio-form';
import { PortfolioMembers } from '../portfolio-members/portfolio-members';
import { PortfolioProgress } from '../portfolio-progress/portfolio-progress';
import { PortfolioProjectCard } from '../portfolio-project-card/portfolio-project-card';

/**
 * A portfolio with a card per project, whether their dates are aligned and their progress; its
 * business owners (and administrators) edit it.
 */
@Component({
  imports: [
    PageHeader,
    PortfolioAlignment,
    PortfolioMembers,
    PortfolioProgress,
    PortfolioProjectCard,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiIcon,
    TuiNotification,
    TuiSkeleton,
  ],
  selector: 'kn-portfolio-page',
  styleUrl: './portfolio-page.scss',
  templateUrl: './portfolio-page.html',
})
export class PortfolioPage {
  private readonly api = inject(PortfolioApi);
  private readonly router = inject(Router);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly notifications = inject(TuiNotificationService);

  protected readonly portfolio = signal<Portfolio | null>(null);
  protected readonly loading = signal(true);
  /** The error code when the portfolio could not be loaded. */
  protected readonly failure = signal<string | null>(null);

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(
        map((params) => Number(params.get('portfolioId'))),
        takeUntilDestroyed(),
      )
      .subscribe((id) => this.load(id));
    const title = inject(TranslatedTitleStrategy);
    effect(() => title.detail.set(this.portfolio()?.fkey ?? null));
    inject(DestroyRef).onDestroy(() => title.detail.set(null));
  }

  protected load(id: number): void {
    this.loading.set(true);
    this.failure.set(null);
    this.api.get(id).subscribe({
      next: (portfolio) => {
        this.portfolio.set(portfolio);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.portfolio.set(null);
        this.loading.set(false);
        this.failure.set(apiError(error).code);
      },
    });
  }

  protected readonly projects = computed(() =>
    [...(this.portfolio()?.projects ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  );
  private readonly admin = inject(Auth).me()?.admin ?? false;
  /** Administrators edit every portfolio, whatever their role in it (PortfolioSecurity). */
  protected readonly canEdit = computed(
    () => this.admin || this.portfolio()?.role === 'BUSINESS_OWNER',
  );

  /** A member who left no longer sees the portfolio, unless they are an administrator. */
  protected ownRoleChanged(role: PortfolioRole | null): void {
    if (role === null && !this.admin) {
      void this.router.navigate(['/portfolios']);
      return;
    }
    this.portfolio.update((portfolio) => portfolio && { ...portfolio, role });
  }

  protected edit(portfolio: Portfolio): void {
    openPortfolioForm(this.dialogs, this.transloco, portfolio).subscribe((updated) => {
      this.portfolio.set(updated);
      this.notify('portfolios.edit.done', { key: updated.fkey });
    });
  }

  protected delete(portfolio: Portfolio): void {
    const params = { key: portfolio.fkey };
    confirmAction(
      this.dialogs,
      this.transloco,
      'portfolios.delete.title',
      'portfolios.delete.content',
      params,
      'portfolios.delete.confirm',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.delete(portfolio.id)))
      .subscribe({
        next: () => {
          this.notify('portfolios.delete.done', params);
          void this.router.navigate(['/portfolios']);
        },
        error: (error: unknown) =>
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), {
              appearance: 'negative',
              label: this.transloco.translate('portfolios.delete.failed'),
            })
            .subscribe(),
      });
  }

  private notify(key: string, params: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }
}
