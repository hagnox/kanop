// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectContext } from '../../../core/project/project-context';
import {
  ProjectSettingsPage,
  SETTINGS_PAGE_HINTS,
  settingsPageLabel,
} from '../../../core/project/project-tabs';
import { PageHeader } from '../../../shared/page-header/page-header';
import { BoardColumnsEditor } from '../board-columns-editor/board-columns-editor';
import { ProjectActors } from '../project-actors/project-actors';
import { ProjectApps } from '../project-apps/project-apps';
import { ProjectTeamSettings } from '../project-team-settings/project-team-settings';
import { ScmSettings } from '../scm-settings/scm-settings';
import { NotesTemplatesEditor } from '../notes-templates-editor/notes-templates-editor';
import { StoryTemplatesEditor } from '../story-templates-editor/story-templates-editor';
import { TagCatalog } from '../../../shared/tag-catalog/tag-catalog';

export type SettingsSectionName = Exclude<ProjectSettingsPage, 'general'>;

/** One settings section as a page, chosen by the route's `section` data. */
@Component({
  imports: [
    BoardColumnsEditor,
    NotesTemplatesEditor,
    PageHeader,
    ProjectActors,
    ProjectApps,
    ProjectTeamSettings,
    ScmSettings,
    StoryTemplatesEditor,
    TagCatalog,
    TranslocoPipe,
  ],
  selector: 'kn-settings-section',
  styleUrl: './settings-section.scss',
  templateUrl: './settings-section.html',
})
export class SettingsSection {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly context = inject(ProjectContext);
  protected readonly section: SettingsSectionName = this.route.snapshot.data['section'];
  protected readonly heading = computed(() => settingsPageLabel(this.section, this.context.type()));
  protected readonly hint = SETTINGS_PAGE_HINTS[this.section];

  constructor() {
    // Repositories are not shown to visitors, tags only to the PO and SM: their link is hidden,
    // an address typed by hand goes back to the general page.
    // Notes templates exist only in Scrum projects, which have releases and sprints.
    effect(() => {
      if (this.context.project() && !this.allowed()) {
        void this.router.navigate(['../general'], { relativeTo: this.route, replaceUrl: true });
      }
    });
  }

  private allowed(): boolean {
    switch (this.section) {
      case 'repositories':
        return this.context.canViewRepositories();
      case 'tags':
        return this.context.canManageTags();
      case 'notes-templates':
        return this.context.type() === 'SCRUM';
      default:
        return true;
    }
  }
}
