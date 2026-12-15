// SPDX-License-Identifier: AGPL-3.0-only
import { TuiRoot } from '@taiga-ui/core';
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DialogFocusCycle } from './shared/dialog-focus-cycle/dialog-focus-cycle';

@Component({
  imports: [DialogFocusCycle, RouterOutlet, TuiRoot],
  selector: 'kn-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}
