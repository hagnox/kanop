// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { DocContainer } from '../../core/docs/doc-container';
import { storyPageGuard } from '../../core/backlog/story-page-guard';
import { sprintPageRedirect } from '../../core/planning/sprint-page-redirect';
import { legacyProjectUrlGuard } from '../../core/project/legacy-project-url-guard';
import { projectTypeGuard } from '../../core/project/project-type-guard';
import { columnsPageTitle } from '../../core/project/columns-page-title';
import { settingsPageLabel } from '../../core/project/project-tabs';
import { ProjectDocContainer } from './project-docs/project-doc-container';
import { docsRoutes } from './project-docs/docs.routes';
import type { SettingsFrame } from '../../shared/settings-layout/settings-layout';

const PROJECT_SETTINGS_FRAME: SettingsFrame = {
  testId: 'kn-project-settings-page',
};

export const PROJECTS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./projects/projects').then((m) => m.Projects) },
  {
    path: 'import',
    title: 'projects.import.title',
    loadComponent: () => import('./project-import/project-import').then((m) => m.ProjectImport),
  },
  {
    path: ':id',
    canMatch: [legacyProjectUrlGuard],
    loadComponent: () => import('./project-layout/project-layout').then((m) => m.ProjectLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'backlog' },
      {
        path: 'backlog',
        title: 'project.tabs.backlog',
        loadComponent: () =>
          import('./project-backlog/project-backlog').then((m) => m.ProjectBacklog),
      },
      {
        path: 'backlog/print',
        title: 'print.pageTitle',
        data: { printScope: 'backlog' },
        loadComponent: () => import('./print-cards/print-cards').then((m) => m.PrintCards),
      },
      {
        path: 'planning/sprints/:sprint/print',
        canMatch: [projectTypeGuard('SCRUM')],
        title: 'print.pageTitle',
        data: { printScope: 'sprint' },
        loadComponent: () => import('./print-cards/print-cards').then((m) => m.PrintCards),
      },
      {
        path: 'planning',
        canMatch: [projectTypeGuard('SCRUM')],
        title: 'project.tabs.planning',
        loadComponent: () =>
          import('./project-planning/project-planning').then((m) => m.ProjectPlanning),
      },
      {
        path: 'board',
        canMatch: [projectTypeGuard('SCRUM')],
        title: 'project.tabs.board',
        loadComponent: () => import('./project-board/project-board').then((m) => m.ProjectBoard),
      },
      {
        path: 'sprints/:sprint',
        redirectTo: sprintPageRedirect,
      },
      // Legacy iceScrum called the board "taskboard": its links keep working.
      { path: 'taskboard', redirectTo: 'board' },
      { path: 'stories/:uid', canMatch: [storyPageGuard], children: [] },
      {
        path: 'retrospective/:sprintId',
        canMatch: [projectTypeGuard('SCRUM')],
        title: 'retrospective.pageTitle',
        loadComponent: () =>
          import('./project-retrospective/project-retrospective').then(
            (m) => m.ProjectRetrospective,
          ),
      },
      {
        path: 'features',
        title: 'project.tabs.features',
        loadComponent: () =>
          import('./project-features/project-features').then((m) => m.ProjectFeatures),
      },
      {
        path: 'docs',
        title: 'project.tabs.docs',
        providers: [{ provide: DocContainer, useClass: ProjectDocContainer }],
        loadComponent: () => import('./project-docs/project-docs').then((m) => m.ProjectDocs),
        children: docsRoutes([
          {
            path: 'reviews',
            title: 'docs.codeLink.reviews.title',
            loadComponent: () =>
              import('./project-docs/docs-reviews/docs-reviews').then((m) => m.DocsReviews),
          },
        ]),
      },
      {
        path: 'kanban',
        canMatch: [projectTypeGuard('KANBAN')],
        title: 'project.tabs.kanban',
        loadComponent: () => import('./project-kanban/project-kanban').then((m) => m.ProjectKanban),
      },
      {
        path: 'reports',
        title: 'project.tabs.reports',
        loadComponent: () => import('./reports-page/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'members',
        title: 'project.tabs.members',
        loadComponent: () =>
          import('./project-members/project-members').then((m) => m.ProjectMembers),
      },
      {
        path: 'settings',
        title: 'project.tabs.settings',
        data: { settingsFrame: PROJECT_SETTINGS_FRAME, titleSuffix: 'project.tabs.settings' },
        loadComponent: () =>
          import('../../shared/settings-layout/settings-layout').then((m) => m.SettingsLayout),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'general' },
          {
            path: 'general',
            title: settingsPageLabel('general', 'SCRUM'),
            loadComponent: () =>
              import('./project-settings/project-settings').then((m) => m.ProjectSettings),
          },
          {
            path: 'preferences',
            title: settingsPageLabel('preferences', 'SCRUM'),
            loadComponent: () =>
              import('./project-preferences/project-preferences').then((m) => m.ProjectPreferences),
          },
          ...(
            [
              'team',
              'columns',
              'templates',
              'notes-templates',
              'tags',
              'actors',
              'apps',
              'repositories',
            ] as const
          ).map((section) => ({
            path: section,
            title: section === 'columns' ? columnsPageTitle : settingsPageLabel(section, 'SCRUM'),
            data: { section },
            loadComponent: () =>
              import('./settings-section/settings-section').then((m) => m.SettingsSection),
          })),
          { path: '**', redirectTo: 'general' },
        ],
      },
    ],
  },
];
