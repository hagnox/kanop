// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDialogService, TuiNotificationService, TuiTitle } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton, TuiTabs } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { finalize } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { discardGuardOptions } from '../../../core/discard-guard';
import { ProjectApi } from '../../../core/project/project-api';
import { SampleProject } from '../../../core/project/sample-project';
import { Project, ProjectScope, ProjectSummary, projectTypeOf } from '../../../model/project';
import { ProjectCreateDialog } from '../project-create-dialog/project-create-dialog';
import { PageHeader } from '../../../shared/page-header/page-header';

const SCOPES: ProjectScope[] = ['mine', 'public'];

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
    TuiSkeleton,
    TuiTabs,
    TuiTitle,
  ],
  selector: 'kn-projects',
  styleUrl: './projects.scss',
  templateUrl: './projects.html',
})
export class Projects {
  private readonly api = inject(ProjectApi);
  private readonly router = inject(Router);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly sample = inject(SampleProject);

  protected readonly tab = signal(0);
  protected readonly SCOPE_KEYS = SCOPES;
  protected readonly projects = signal<ProjectSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly placeholders = [1, 2, 3];
  protected readonly typeOf = projectTypeOf;
  protected readonly creatingSample = signal(false);

  constructor() {
    this.load();
  }

  protected selectTab(index: number): void {
    if (index === this.tab()) {
      return;
    }
    this.tab.set(index);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(SCOPES[this.tab()]).subscribe({
      next: (projects) => {
        this.projects.set([...projects].sort((a, b) => Number(a.archived) - Number(b.archived)));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.projects.set([]);
        this.loading.set(false);
        this.failed.set(true);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
          })
          .subscribe();
      },
    });
  }

  protected openCreate(): void {
    this.dialogs
      .open<Project>(new PolymorpheusComponent(ProjectCreateDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('projects.create.title'),
        size: 'm',
      })
      .subscribe((project) => this.open(project));
  }

  protected createSample(): void {
    this.creatingSample.set(true);
    this.sample
      .create()
      .pipe(finalize(() => this.creatingSample.set(false)))
      .subscribe((project) => this.open(project));
  }

  private open(project: Project): void {
    void this.router.navigate(['/projects', project.pkey]);
  }
}
