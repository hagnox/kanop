// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon, TuiLink } from '@taiga-ui/core';
import { TuiBadge, TuiProgress } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { neighbourIndex } from '../../../core/backlog/rank';
import { moveIcons } from '../../../core/layout/display-mode';
import {
  FEATURE_STATES,
  FEATURE_TYPES,
  Feature,
  featureStateAppearance,
  featureStateIcon,
} from '../../../model/backlog';
import { DropList } from '../../../shared/drop-list/drop-list';
import { FeatureNote } from '../../../shared/feature-note/feature-note';
import { NoteTags } from '../../../shared/note-tags/note-tags';

export interface FeatureMove {
  feature: Feature;
  index: number;
}

@Component({
  imports: [
    LocalizedNumberPipe,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    DropList,
    FeatureNote,
    NoteTags,
    PluralKeyPipe,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiHint,
    TuiIcon,
    TuiLink,
    TuiProgress,
  ],
  selector: 'kn-feature-list',
  styleUrl: './feature-list.scss',
  templateUrl: './feature-list.html',
})
export class FeatureList {
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());

  readonly features = input.required<Feature[]>();
  /** Rank moves (drag and keyboard): only offered from the real rank order. */
  readonly canManage = input(false);
  readonly canCreate = input(false);
  /** Legacy display mode: feature notes in a grid, or one row per feature. */
  readonly mode = input<'grid' | 'list'>('list');
  protected readonly moveIcons = computed(() => moveIcons(this.mode()));
  readonly selectedId = input<number | null>(null);
  readonly open = output<Feature>();
  readonly move = output<FeatureMove>();
  readonly create = output<void>();

  /**
   * Shared column widths of the list rows, so type, state and what follows line up from one row
   * to the next: type and state sized for their longest label in the active language.
   */
  protected readonly columns = computed(() => {
    this.translation();
    const longest = (keys: string[]) =>
      Math.max(...keys.map((key) => this.transloco.translate(key).length));
    const types = longest(FEATURE_TYPES.map((type) => `backlog.featureType.${type}`));
    const states = longest(FEATURE_STATES.map((state) => `backlog.featureState.${state}`));
    return {
      '--kn-feature-type': `calc(${types}ch + 1rem)`,
      '--kn-feature-state': `calc(${states}ch + 2.25rem)`,
    };
  });
  protected readonly announcement = signal('');
  protected readonly stateAppearance = featureStateAppearance;
  protected readonly stateIcon = featureStateIcon;

  protected neighbour(index: number, direction: -1 | 1): number | null {
    return neighbourIndex(index, direction, this.features().length);
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.requestMove(event.previousIndex, event.currentIndex);
  }

  protected requestMove(from: number, to: number): void {
    const feature = this.features()[from];
    if (!feature || from === to) {
      return;
    }
    this.move.emit({ feature, index: to });
    this.announcement.set(
      this.transloco.translate('backlog.announce.featureMoved', {
        name: feature.name,
        position: to + 1,
        total: this.features().length,
      }),
    );
  }
}
