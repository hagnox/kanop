// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { map, of, switchMap } from 'rxjs';
import { ProjectContext } from '../../../core/project/project-context';
import { followProject } from '../../../core/project/project-live';
import { ProjectRef, projectRefOf } from '../../../core/project/project-ref';
import { TranslatedTitleStrategy } from '../../../core/title/translated-title-strategy';
import { NotFoundState } from '../../../shared/not-found-state/not-found-state';
import { registerProjectCreateActions } from '../project-create-actions';

@Component({
  imports: [NotFoundState, RouterOutlet, TranslocoPipe, TuiBlockStatus, TuiButton, TuiSkeleton],
  selector: 'kn-project-layout',
  styleUrl: './project-layout.scss',
  templateUrl: './project-layout.html',
})
export class ProjectLayout {
  private readonly route = inject(ActivatedRoute);
  protected readonly context = inject(ProjectContext);

  protected readonly placeholders = [1, 2, 3];
  private currentRef: ProjectRef | null = null;

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => projectRefOf(params.get('id'))),
        switchMap((ref) => {
          this.currentRef = ref;
          if (ref === null) {
            this.context.clear();
            this.context.notFound.set(true);
            return of(null);
          }
          return this.context.ensureLoaded(ref);
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    followProject();
    registerProjectCreateActions();
    const title = inject(TranslatedTitleStrategy);
    effect(() => {
      const project = this.context.project();
      title.detail.set(project?.pkey ?? null);
    });
    inject(DestroyRef).onDestroy(() => {
      this.context.clear();
      title.detail.set(null);
    });
  }

  protected retry(): void {
    if (this.currentRef !== null) {
      this.context.load(this.currentRef).subscribe();
    }
  }
}
