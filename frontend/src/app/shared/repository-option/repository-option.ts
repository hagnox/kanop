// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, TuiIcon } from '@taiga-ui/core';
import { FORGE_ICON, ScmType } from '../../model/scm';

/**
 * A repository in a dropdown: its forge icon and its full path, cut with a hint when the list is
 * narrower. The forge name is read out to screen readers.
 */
@Component({
  imports: [TranslocoPipe, TuiHint, TuiIcon],
  selector: 'kn-repository-option',
  styleUrl: './repository-option.scss',
  templateUrl: './repository-option.html',
})
export class RepositoryOption {
  /** Null when the repository is not in the loaded list (it left the project). */
  readonly type = input.required<ScmType | null>();
  readonly path = input.required<string>();
  protected readonly icon = computed(() => {
    const type = this.type();
    return type === null ? '@tui.git-branch' : FORGE_ICON[type];
  });
}
