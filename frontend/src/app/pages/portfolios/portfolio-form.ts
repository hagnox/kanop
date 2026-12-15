// SPDX-License-Identifier: AGPL-3.0-only
import { TuiDialogService } from '@taiga-ui/core';
import { TranslocoService } from '@jsverse/transloco';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Observable } from 'rxjs';
import { discardGuardOptions } from '../../core/discard-guard';
import { Portfolio } from '../../model/portfolio';
import { PortfolioFormDialog } from './portfolio-form-dialog/portfolio-form-dialog';

/** Opens the creation dialog, or the edition one for `portfolio`; emits the saved portfolio. */
export function openPortfolioForm(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  portfolio: Portfolio | null,
): Observable<Portfolio> {
  return dialogs.open<Portfolio>(new PolymorpheusComponent(PortfolioFormDialog), {
    ...discardGuardOptions(dialogs, transloco),
    label: transloco.translate(portfolio ? 'portfolios.edit.title' : 'portfolios.create.title'),
    data: portfolio,
    size: 'm',
  });
}
