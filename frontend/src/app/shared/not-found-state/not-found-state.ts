// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton } from '@taiga-ui/core';
import { TuiBlockStatus } from '@taiga-ui/layout';

@Component({
  imports: [RouterLink, TranslocoPipe, TuiBlockStatus, TuiButton],
  selector: 'kn-not-found-state',
  styleUrl: './not-found-state.scss',
  templateUrl: './not-found-state.html',
})
export class NotFoundState {
  readonly titleKey = input.required<string>();
  readonly messageKey = input.required<string>();
  readonly messageTestId = input<string>();
  readonly backLinkTestId = input<string>();
  readonly backLink = input('/projects');
  readonly backLabelKey = input('project.backToProjects');
}
