// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiNotification } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { formatDate } from '../../../core/planning/format';
import { PortfolioApi } from '../../../core/portfolio/portfolio-api';
import { projectList } from '../../../core/portfolio/project-list';
import { Portfolio, type PortfolioAlignment as Alignment } from '../../../model/portfolio';

const APPEARANCE: Record<Alignment['status'], string> = {
  ALIGNED: 'positive',
  MISALIGNED: 'warning',
  NOT_ENOUGH_DATES: 'info',
};

const MESSAGE: Record<Alignment['status'], string> = {
  ALIGNED: 'portfolios.alignment.aligned',
  MISALIGNED: 'portfolios.alignment.misaligned',
  NOT_ENOUGH_DATES: 'portfolios.alignment.notEnough',
};

/**
 * Whether the projects of a portfolio share their coming release and sprint dates. Reloaded when
 * the portfolio changes, since its projects may have.
 */
@Component({
  imports: [TranslocoPipe, TuiNotification, TuiSkeleton],
  selector: 'kn-portfolio-alignment',
  styleUrl: './portfolio-alignment.scss',
  templateUrl: './portfolio-alignment.html',
})
export class PortfolioAlignment {
  private readonly api = inject(PortfolioApi);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly portfolio = input.required<Portfolio>();

  protected readonly alignment = rxResource({
    params: () => this.portfolio(),
    stream: ({ params }) => this.api.alignment(params.id),
  });

  protected readonly view = computed(() => {
    if (!this.alignment.hasValue()) {
      return null;
    }
    const { status, alignedUntil, misaligned } = this.alignment.value();
    const lang = this.lang();
    return {
      status,
      appearance: APPEARANCE[status],
      message: MESSAGE[status],
      params: {
        date: alignedUntil ? formatDate(alignedUntil, lang) : '',
        projects: projectList(misaligned, lang),
      },
    };
  });
}
