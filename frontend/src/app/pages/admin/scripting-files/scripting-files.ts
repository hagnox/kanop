// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiHint } from '@taiga-ui/core';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { ScriptFile } from '../../../model/scripting';
import { ScriptStatusBadge } from '../script-status-badge/script-status-badge';

@Component({
  imports: [ScriptStatusBadge, TranslocoPipe, TuiBlockStatus, TuiHint, TuiTable],
  selector: 'kn-scripting-files',
  styleUrl: '../admin-table.scss',
  templateUrl: './scripting-files.html',
})
export class ScriptingFiles {
  readonly files = input.required<ScriptFile[]>();

  protected readonly columns = ['kind', 'name', 'file', 'status', 'message'];
}
