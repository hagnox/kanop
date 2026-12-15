// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalizedNumberPipe } from '../../core/i18n/localized-number-pipe';

/** Velocity of a team ("12.5 pts"), or "No closed sprint yet" while it has none. */
@Component({
  imports: [LocalizedNumberPipe, TranslocoPipe],
  selector: 'kn-team-velocity',
  styleUrl: './team-velocity.scss',
  templateUrl: './team-velocity.html',
})
export class TeamVelocity {
  readonly velocity = input.required<number | null>();
}
