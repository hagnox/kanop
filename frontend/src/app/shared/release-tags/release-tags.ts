// SPDX-License-Identifier: AGPL-3.0-only
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon, TuiLink } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { safeUrl } from '../../core/scm/dev-links';
import { ScmApi } from '../../core/scm/scm-api';
import { FORGE_ICON, ReleaseTag } from '../../model/scm';

/** Git tags linked to a release (tags named after its version), each with its forge link. */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiHint, TuiIcon, TuiLink, TuiSkeleton],
  selector: 'kn-release-tags',
  styleUrl: './release-tags.scss',
  templateUrl: './release-tags.html',
})
export class ReleaseTags {
  private readonly api = inject(ScmApi);

  readonly projectId = input.required<number>();
  readonly releaseId = input.required<number>();

  protected readonly tags = signal<ReleaseTag[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly icon = FORGE_ICON;
  protected readonly url = safeUrl;

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const releaseId = this.releaseId();
      untracked(() => this.load(projectId, releaseId));
    });
  }

  protected load(projectId = this.projectId(), releaseId = this.releaseId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.releaseTags(projectId, releaseId).subscribe({
      next: (tags) => {
        this.tags.set(tags);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected shortSha(sha: string | null): string {
    return sha === null ? '' : sha.slice(0, 7);
  }
}
