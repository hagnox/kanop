// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, computed, inject, signal } from '@angular/core';
import { DocContainer } from '../../../core/docs/doc-container';
import { DocTarget } from '../../../core/docs/doc-target';
import { ActorNames } from '../../../core/events/actor-names';
import { onProjectEvents } from '../../../core/events/live-events';
import { ProjectContext } from '../../../core/project/project-context';
import { DOC_CODE_LINKS_APP, DOC_DIAGRAMS_APP } from '../../../model/apps';
import { KanopEvent } from '../../../model/event';

/** The docs of the open project. */
@Injectable()
export class ProjectDocContainer extends DocContainer {
  private readonly context = inject(ProjectContext);
  private readonly names = inject(ActorNames);

  readonly kind = 'project';

  readonly target = computed<DocTarget | null>(() => this.context.project()?.id ?? null);
  readonly key = this.context.key;
  readonly home = computed(() => {
    const key = this.key();
    return key === null ? null : ['/projects', key, 'docs'];
  });
  readonly heading = signal(null).asReadonly();
  readonly crumbs = signal([]).asReadonly();
  readonly headerActions = null;
  readonly canWrite = this.context.canTeamWrite;
  readonly canComment = this.context.canComment;
  readonly archived = computed(() => this.context.project()?.archived ?? false);
  readonly codeLinks = computed(() => this.context.isAppActive(DOC_CODE_LINKS_APP));
  readonly diagrams = computed(() => this.context.isAppActive(DOC_DIAGRAMS_APP));
  readonly projectType = this.context.type;

  onEvents(entity: string, handle: (event: KanopEvent, target: DocTarget) => void): void {
    onProjectEvents(() => this.context.project()?.id ?? null, entity, handle);
  }

  actorName(actorId: number | null) {
    return this.names.of(this.context.project()!.id, actorId);
  }
}
