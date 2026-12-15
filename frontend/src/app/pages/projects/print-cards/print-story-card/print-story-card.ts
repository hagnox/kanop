// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ClampHint } from '../../../../shared/clamp-hint/clamp-hint';
import { TuiIcon } from '@taiga-ui/core';
import { PluralKeyPipe } from '../../../../core/i18n/plural-key-pipe';
import { Feature, Story, storyTypeIcon } from '../../../../model/backlog';
import { FeatureChip } from '../../../../shared/feature-chip/feature-chip';

/** One story on paper: key, name, type, effort, state, description, feature, dependency, tests. */
@Component({
  imports: [ClampHint, FeatureChip, PluralKeyPipe, TranslocoPipe, TuiIcon],
  selector: 'kn-print-story-card',
  styleUrl: './print-story-card.scss',
  templateUrl: './print-story-card.html',
})
export class PrintStoryCard {
  readonly story = input.required<Story>();
  readonly feature = input<Feature | null>(null);
  readonly dependsOn = input<Story | null>(null);

  protected readonly typeIcon = computed(() => storyTypeIcon(this.story().type));
  /** Tests per state, each only when there is one (legacy card). */
  protected readonly tests = computed(() => {
    const story = this.story();
    const failed = story.acceptanceTestFailedCount;
    const toCheck = story.acceptanceTestToCheckCount;
    const success = story.acceptanceTestCount - failed - toCheck;
    return [
      { key: 'print.testsToCheck', count: toCheck },
      { key: 'print.testsFailed', count: failed },
      { key: 'print.testsSuccess', count: success },
    ].filter((entry) => entry.count > 0);
  });
}
