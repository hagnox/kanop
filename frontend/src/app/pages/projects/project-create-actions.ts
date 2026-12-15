// SPDX-License-Identifier: AGPL-3.0-only
import { computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { forkJoin } from 'rxjs';
import { apiError, errorMessage } from '../../core/api-error';
import { FeatureApi } from '../../core/backlog/feature-api';
import { StoryApi } from '../../core/backlog/story-api';
import { CreateActions } from '../../core/layout/create-actions/create-actions';
import { SprintApi } from '../../core/planning/sprint-api';
import { ProjectContext } from '../../core/project/project-context';
import { referenceOf } from '../../core/scm/reference';
import { openStoryCreateDialog } from './story-create-dialog/story-create-dialog';
import { openTaskCreateDialog } from './task-create-dialog/task-create-dialog';

/**
 * Fills the header "Create" menu while a project is open: a story (sandbox), and in a Scrum
 * project an urgent task of the running sprint. Call it in the project layout's injection context;
 * the entries leave with it.
 */
export function registerProjectCreateActions(): void {
  const context = inject(ProjectContext);
  const dialogs = inject(TuiDialogService);
  const notifications = inject(TuiNotificationService);
  const transloco = inject(TranslocoService);
  const features = inject(FeatureApi);
  const stories = inject(StoryApi);
  const sprints = inject(SprintApi);
  const actions = inject(CreateActions);

  const notify = (key: string, params: Record<string, string>, appearance = 'positive') =>
    notifications.open(transloco.translate(key, params), { appearance }).subscribe();
  const fail = (error: unknown) =>
    notifications
      .open(errorMessage(transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();

  const createStory = () => {
    const project = context.project();
    if (!project) {
      return;
    }
    forkJoin([features.list(project.id), stories.list(project.id)]).subscribe({
      next: ([projectFeatures, projectStories]) =>
        openStoryCreateDialog(dialogs, transloco, {
          projectId: project.id,
          pkey: project.pkey,
          features: projectFeatures,
          stories: projectStories,
        }).subscribe((story) => {
          actions.announceCreated('story');
          notify('backlog.create.success', { id: `${project.pkey}-${story.uid}` });
        }),
      error: fail,
    });
  };

  const createTask = () => {
    const project = context.project();
    if (!project) {
      return;
    }
    sprints.listByState(project.id, 'IN_PROGRESS').subscribe({
      next: ([sprint]) => {
        if (!sprint) {
          notify('shell.create.noSprint', {}, 'warning');
          return;
        }
        openTaskCreateDialog(dialogs, transloco, transloco.translate('board.create.URGENTTitle'), {
          projectId: project.id,
          sprintId: sprint.id,
          storyId: null,
          type: 'URGENT',
        }).subscribe((task) => {
          actions.announceCreated('task');
          notify('board.created', { ref: referenceOf(null, project.pkey, 'TASK', task.uid) });
        });
      },
      error: fail,
    });
  };

  actions.register([
    {
      id: 'story',
      label: 'shell.create.story',
      icon: '@tui.file-plus',
      available: context.canCreateStory,
      run: createStory,
    },
    {
      id: 'task',
      label: 'shell.create.task',
      icon: '@tui.square-plus',
      available: computed(() => context.isScrum() && context.canWriteTasks()),
      run: createTask,
    },
  ]);
}
