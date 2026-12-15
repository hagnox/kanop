// SPDX-License-Identifier: AGPL-3.0-only
import {
  DestroyRef,
  Service,
  Signal,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ProjectContext } from '../project/project-context';

/** A sprint shown by the page (the task board's), offered to the assistant as context. */
export interface AssistantSprint {
  id: number;
  name: string;
}

/**
 * What the assistant is told about the page: the open project and the sprint a page shows. The
 * user may leave either out (the chips of the panel); a new page offers them again.
 */
@Service()
export class AssistantContext {
  private readonly projects = inject(ProjectContext);

  /** Set by the pages that show one sprint, cleared when they go. */
  readonly pageSprint = signal<AssistantSprint | null>(null);
  private readonly projectLeftOut = signal(false);
  private readonly sprintLeftOut = signal(false);

  readonly project = computed(() => (this.projectLeftOut() ? null : this.projects.project()));
  readonly sprint = computed(() =>
    this.project() === null || this.sprintLeftOut() ? null : this.pageSprint(),
  );
  readonly projectId = computed(() => this.project()?.id ?? null);
  readonly sprintId = computed(() => this.sprint()?.id ?? null);

  constructor() {
    effect(() => {
      this.projects.project()?.id;
      untracked(() => this.projectLeftOut.set(false));
    });
    effect(() => {
      this.pageSprint()?.id;
      untracked(() => this.sprintLeftOut.set(false));
    });
  }

  leaveOutProject(): void {
    this.projectLeftOut.set(true);
  }

  leaveOutSprint(): void {
    this.sprintLeftOut.set(true);
  }
}

/**
 * Offers the sprint a page shows to the assistant while the page lives. Call it in the page's
 * injection context.
 */
export function offerSprintToAssistant(sprint: Signal<AssistantSprint | null>): void {
  const context = inject(AssistantContext);
  effect(() => {
    const shown = sprint();
    untracked(() => context.pageSprint.set(shown ? { id: shown.id, name: shown.name } : null));
  });
  inject(DestroyRef).onDestroy(() => context.pageSprint.set(null));
}
