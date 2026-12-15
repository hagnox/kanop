// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { NotFoundState } from '../../shared/not-found-state/not-found-state';

@Component({
  imports: [NotFoundState],
  selector: 'kn-not-found',
  styleUrl: './not-found.scss',
  templateUrl: './not-found.html',
})
export class NotFound {}
