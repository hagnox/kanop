// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHintOverflow, TuiIcon } from '@taiga-ui/core';
import { TuiProgress } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { ParkingLotFeature } from '../../../model/report';

/** Legacy parking lot: one bar per feature, in the feature's colour, filled with its share of done stories. */
@Component({
  imports: [
    LocalizedNumberPipe,
    PluralKeyPipe,
    TranslocoPipe,
    TuiBlockStatus,
    TuiHintOverflow,
    TuiIcon,
    TuiProgress,
  ],
  selector: 'kn-parking-lot',
  styleUrl: './parking-lot.scss',
  templateUrl: './parking-lot.html',
})
export class ParkingLot {
  readonly features = input.required<readonly ParkingLotFeature[]>();
  readonly testid = input.required<string>();
  readonly emptyKey = input('reports.parkingLot.empty');
}
