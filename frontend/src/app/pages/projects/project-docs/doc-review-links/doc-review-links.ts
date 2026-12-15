// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, TuiLink } from '@taiga-ui/core';
import { DateTimePipe } from '../../../../core/i18n/date-time-pipe';
import { DocPageReview } from '../../../../model/doc';

/** The merged pull or merge requests a page is to be reviewed for, each linking to the forge. */
@Component({
  imports: [DateTimePipe, TranslocoPipe, TuiHint, TuiLink],
  selector: 'kn-doc-review-links',
  styleUrl: './doc-review-links.scss',
  templateUrl: './doc-review-links.html',
})
export class DocReviewLinks {
  readonly reviews = input.required<readonly DocPageReview[]>();
}
