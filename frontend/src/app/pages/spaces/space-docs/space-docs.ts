// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { map } from 'rxjs';
import { DocContainer } from '../../../core/docs/doc-container';
import { TranslatedTitleStrategy } from '../../../core/title/translated-title-strategy';
import { NotFoundState } from '../../../shared/not-found-state/not-found-state';
import { ProjectDocs } from '../../projects/project-docs/project-docs';
import { SpaceContext } from '../space-context';
import { SpaceDocContainer } from '../space-doc-container';

/** A documentation space: its pages in the same docs layout as a project's. */
@Component({
  imports: [NotFoundState, ProjectDocs, TranslocoPipe, TuiBlockStatus, TuiButton, TuiSkeleton],
  providers: [
    SpaceContext,
    SpaceDocContainer,
    { provide: DocContainer, useExisting: SpaceDocContainer },
  ],
  selector: 'kn-space-docs',
  styleUrl: './space-docs.scss',
  templateUrl: './space-docs.html',
})
export class SpaceDocs {
  protected readonly context = inject(SpaceContext);
  private readonly key = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('spaceKey'))),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      const key = this.key();
      if (key !== null) {
        untracked(() => this.context.open(key));
      }
    });
    const title = inject(TranslatedTitleStrategy);
    effect(() => title.detail.set(this.context.space()?.name ?? null));
    inject(DestroyRef).onDestroy(() => title.detail.set(null));
  }
}
