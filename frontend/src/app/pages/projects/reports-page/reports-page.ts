// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject } from '@angular/core';
import { ProjectContext } from '../../../core/project/project-context';
import { projectTypeOf } from '../../../model/project';
import { ProjectReports } from '../project-reports/project-reports';
import { ScrumReports } from '../scrum-reports/scrum-reports';

/** The Reports window: Kanban flow metrics or Scrum velocity and parking lot, by project type. */
@Component({
  imports: [ProjectReports, ScrumReports],
  selector: 'kn-reports-page',
  styleUrl: './reports-page.scss',
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  private readonly context = inject(ProjectContext);
  protected readonly type = computed(() => {
    const project = this.context.project();
    return project ? projectTypeOf(project) : null;
  });
}
