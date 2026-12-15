// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiLink, TuiNotification, TuiNotificationService } from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { ProjectAppsApi } from '../../../core/project/project-apps-api';
import { ProjectContext } from '../../../core/project/project-context';
import { EnabledApp, ProjectApp, docsUrl } from '../../../model/apps';

interface AppState {
  key: string;
  appearance: string;
}

/** The badge of an app: on or available. */
function stateOf(app: ProjectApp): AppState {
  return app.active
    ? { key: 'active', appearance: 'positive' }
    : { key: 'available', appearance: 'neutral' };
}

function enabledOf(apps: readonly ProjectApp[]): EnabledApp[] {
  return apps
    .filter((app) => app.enabled === true)
    .map((app) => ({ id: app.id, active: app.active }));
}

/**
 * Project settings > Apps: the catalogue with each app's state. Product Owners and Scrum
 * Masters switch apps on and off; disabling keeps the app's settings. The open project's `apps`
 * follow (here and from other tabs through the live project), so the app's screens show or hide.
 */
@Component({
  imports: [
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiLink,
    TuiNotification,
    TuiSkeleton,
  ],
  selector: 'kn-project-apps',
  styleUrl: './project-apps.scss',
  templateUrl: './project-apps.html',
})
export class ProjectApps {
  private readonly api = inject(ProjectAppsApi);
  private readonly auth = inject(Auth);
  private readonly context = inject(ProjectContext);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly editable = input(false);

  protected readonly apps = signal<ProjectApp[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly switching = signal<string | null>(null);
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  // The project's own view of its apps: a change made elsewhere (another tab) reloads the list.
  private readonly projectApps = computed(() => JSON.stringify(this.context.project()?.apps ?? []));
  private shownApps: string | null = null;

  constructor() {
    if (!this.auth.config()) {
      this.auth.loadConfig().subscribe({ error: () => undefined });
    }
    effect(() => {
      const projectId = this.projectId();
      const current = this.projectApps();
      untracked(() => {
        if (current !== this.shownApps) {
          this.load(projectId);
        }
      });
    });
  }

  protected state(app: ProjectApp): AppState {
    return stateOf(app);
  }

  /** Null while the server configuration is unknown or names no documentation. */
  protected docs(app: ProjectApp): string | null {
    const base = this.auth.config()?.docsUrl;
    return base ? docsUrl(base, app.docsPath, this.transloco.getActiveLang()) : null;
  }

  protected load(projectId = this.projectId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(projectId).subscribe({
      next: (apps) => {
        this.show(apps);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected toggle(app: ProjectApp): void {
    if (!this.editable() || this.switching()) {
      return;
    }
    this.switching.set(app.id);
    const call = app.enabled
      ? this.api.disable(this.projectId(), app.id)
      : this.api.enable(this.projectId(), app.id);
    call.subscribe({
      next: (updated) => {
        this.switching.set(null);
        this.show(this.apps().map((item) => (item.id === updated.id ? updated : item)));
        this.updateProject();
        const name = this.transloco.translate(`apps.${updated.id}.name`);
        this.notifications
          .open(
            this.transloco.translate(updated.enabled ? 'apps.enabled' : 'apps.disabled', { name }),
            { appearance: 'positive' },
          )
          .subscribe();
      },
      error: (error: unknown) => {
        this.switching.set(null);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
        this.load();
      },
    });
  }

  private show(apps: ProjectApp[]): void {
    this.apps.set(apps);
    this.shownApps = JSON.stringify(enabledOf(apps));
  }

  // This tab's own change comes back on the stream marked as ours and is skipped there.
  private updateProject(): void {
    const project = this.context.project();
    if (project && project.id === this.projectId()) {
      this.context.set({ ...project, apps: enabledOf(this.apps()) });
    }
  }
}
