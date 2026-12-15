// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiLink, TuiTitle } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { apiError } from '../../../core/api-error';
import { SettingsAccess } from '../../../core/settings/settings-access';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';
import { ProjectSummary } from '../../../model/project';
import { PageHeader } from '../../../shared/page-header/page-header';

const byName = (a: ProjectSummary, b: ProjectSummary): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/**
 * Settings > Projects I manage: the projects the user is Product Owner or Scrum Master of, each
 * leading to its own settings, which stay in the project.
 */
@Component({
  imports: [
    PageHeader,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiHint,
    TuiLink,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-managed-projects',
  styleUrl: './managed-projects.scss',
  templateUrl: './managed-projects.html',
})
export class ManagedProjects {
  private readonly access = inject(SettingsAccess);

  protected readonly crumbs = settingsCrumbs('projects');
  protected readonly heading = settingsLabel('projects');
  protected readonly projects = signal<ProjectSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly failureCode = signal<string | null>(null);
  protected readonly placeholders = [1, 2, 3];

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failureCode.set(null);
    this.access.managedProjects().subscribe({
      next: (projects) => {
        this.projects.set([...projects].sort(byName));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failureCode.set(apiError(error).code);
      },
    });
  }
}
