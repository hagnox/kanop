// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiLink, TuiNotification } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { ProjectContext } from '../../../core/project/project-context';
import { ScmApi } from '../../../core/scm/scm-api';
import { FORGE_AUTOMATION_APP, ISSUE_SYNC_APP } from '../../../model/apps';
import { ScmConnection } from '../../../model/scm';
import { ScmConnections } from '../scm-connections/scm-connections';
import { ScmReferenceSettings } from '../scm-reference-settings/scm-reference-settings';
import { ScmRules } from '../scm-rules/scm-rules';
import { ScmRepositories } from '../scm-repositories/scm-repositories';

/**
 * Project settings, section "Repositories": forge connections, linked repositories, the
 * reference format and the automatic transitions. Product Owners and Scrum Masters edit and see everything; other members only
 * see the linked repositories (the server keeps connections and settings to PO / SM). The automatic transitions are
 * the forge automation app: hidden, with a pointer to Apps, while it is not active (the stored rules stay).
 */
@Component({
  imports: [
    RouterLink,
    ScmConnections,
    ScmReferenceSettings,
    ScmRepositories,
    ScmRules,
    TranslocoPipe,
    TuiButton,
    TuiCardLarge,
    TuiLink,
    TuiNotification,
    TuiSkeleton,
  ],
  selector: 'kn-scm-settings',
  styleUrl: './scm-settings.scss',
  templateUrl: './scm-settings.html',
})
export class ScmSettings {
  private readonly api = inject(ScmApi);
  protected readonly context = inject(ProjectContext);
  protected readonly automation = computed(() => this.context.isAppActive(FORGE_AUTOMATION_APP));
  protected readonly issueSync = computed(() => this.context.isAppActive(ISSUE_SYNC_APP));

  readonly projectId = input.required<number>();
  readonly pkey = input.required<string>();

  protected readonly connections = signal<ScmConnection[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  /** Server configuration problem (encryption key) reported by a save; cleared by the next one. */
  protected readonly sectionError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      if (this.context.canViewScmSettings()) {
        untracked(() => this.load(projectId));
      }
    });
  }

  /** The Apps section of the same settings page. */
  protected load(projectId = this.projectId()): void {
    this.loading.set(this.connections().length === 0);
    this.failed.set(false);
    this.api.connections(projectId).subscribe({
      next: (connections) => {
        this.connections.set(connections);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  /** A connection was saved or deleted: the list is read again and an old notice goes away. */
  protected onChanged(): void {
    this.sectionError.set(null);
    this.load();
  }
}
