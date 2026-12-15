// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { map } from 'rxjs';
import { ProjectType, projectTypeOf } from '../../model/project';
import { ProjectContext } from './project-context';
import { projectRefOf } from './project-ref';
import { settingsPageLabel } from './project-tabs';

/**
 * Tab title of the project settings columns page, named after the board of the project type like
 * its sidebar entry. The project id is a param of an ancestor route: params are not inherited past
 * the settings layout.
 */
export const columnsPageTitle: ResolveFn<string> = (route) => {
  const id = route.pathFromRoot.find((level) => level.paramMap.has('id'))?.paramMap.get('id');
  const ref = projectRefOf(id);
  const key = (type: ProjectType) => settingsPageLabel('columns', type);
  return ref === null
    ? key('SCRUM')
    : inject(ProjectContext)
        .ensureLoaded(ref)
        .pipe(map((project) => key(projectTypeOf(project))));
};
