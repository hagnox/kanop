// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { DocContainer } from '../../core/docs/doc-container';
import { DocTarget, spaceTarget } from '../../core/docs/doc-target';
import { spaceHome } from '../../core/docs/space-path';
import { onSpaceEvents } from '../../core/events/live-events';
import { KanopEvent } from '../../model/event';
import { ProjectType } from '../../model/project';
import { SpaceContext } from './space-context';
import { SpaceHeaderActions } from './space-header-actions/space-header-actions';

/** The docs of the open documentation space. */
@Injectable()
export class SpaceDocContainer extends DocContainer {
  private readonly context = inject(SpaceContext);

  readonly kind = 'space';

  readonly target = computed<DocTarget | null>(() => {
    const id = this.context.space()?.id;
    return id === undefined ? null : spaceTarget(id);
  });
  readonly key = computed(() => this.context.space()?.key ?? null);
  readonly home = computed(() => {
    const key = this.key();
    return key === null ? null : spaceHome(key);
  });
  readonly heading = computed(() => this.context.space()?.name ?? null);
  readonly crumbs = signal([
    { key: 'spaces.title', link: '/spaces', testId: 'kn-page-crumb-spaces' },
  ]).asReadonly();
  readonly headerActions = SpaceHeaderActions;
  readonly canWrite = this.context.canWrite;
  /** Every member comments, readers too. */
  readonly canComment = computed(() => this.context.space() !== null);
  readonly archived = signal(false).asReadonly();
  readonly codeLinks = signal(false).asReadonly();
  readonly diagrams = signal(false).asReadonly();
  readonly projectType: Signal<ProjectType> = signal<ProjectType>('SCRUM').asReadonly();

  onEvents(entity: string, handle: (event: KanopEvent, target: DocTarget) => void): void {
    onSpaceEvents(
      () => this.context.space()?.id ?? null,
      entity,
      (event, spaceId) => handle(event, spaceTarget(spaceId)),
    );
  }

  actorName(actorId: number | null): Observable<string | null> {
    return this.context.actorName(actorId);
  }
}
