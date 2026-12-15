// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { ProjectSummary } from '../../model/project';
import { ScriptingAvailability } from '../admin/scripting-availability';
import { Auth } from '../auth/auth';
import { ProjectApi } from '../project/project-api';
import { SETTINGS_SECTIONS, SettingsRight, SettingsSection } from './settings-sections';

type Rights = Record<SettingsRight, boolean>;

const USER_ONLY: Rights = { user: true, projectManager: false, admin: false, scripting: false };

const allowedBy = (rights: Rights) => SETTINGS_SECTIONS.filter((section) => rights[section.right]);

/** Whether the signed-in user may see a settings section, for the sidebar and the guards. */
@Service()
export class SettingsAccess {
  private readonly auth = inject(Auth);
  private readonly scripting = inject(ScriptingAvailability);
  private readonly projects = inject(ProjectApi);
  private readonly me$ = toObservable(this.auth.me);

  /** Projects the user is Product Owner or Scrum Master of, asked anew on each call. */
  managedProjects(): Observable<ProjectSummary[]> {
    return this.projects
      .list('mine')
      .pipe(
        map((projects) =>
          projects.filter((project) =>
            project.myRoles.some((role) => role === 'PRODUCT_OWNER' || role === 'SCRUM_MASTER'),
          ),
        ),
      );
  }

  allowed(right: SettingsRight): Observable<boolean> {
    if (right === 'user') {
      return of(true);
    }
    return this.auth.ensureLoaded().pipe(
      switchMap((user) => {
        const admin = user?.admin ?? false;
        switch (right) {
          case 'admin':
            return of(admin);
          case 'scripting':
            return this.scriptingFor(admin);
          case 'projectManager':
            return user ? this.managesProjects() : of(false);
        }
      }),
    );
  }

  /**
   * Sections the user may see, in registry order. The personal ones come at once; the others once
   * every right has answered, so the list changes at most once.
   */
  visibleSections(): Observable<readonly SettingsSection[]> {
    return this.me$.pipe(
      switchMap((user) => {
        if (!user) {
          return of(USER_ONLY);
        }
        const admin = user.admin ?? false;
        return combineLatest({
          projectManager: this.managesProjects(),
          scripting: this.scriptingFor(admin),
        }).pipe(map((rights): Rights => ({ ...rights, user: true, admin })));
      }),
      map(allowedBy),
      startWith(allowedBy(USER_ONLY)),
    );
  }

  private managesProjects(): Observable<boolean> {
    return this.managedProjects().pipe(
      map((projects) => projects.length > 0),
      catchError(() => of(false)),
    );
  }

  // Asked only for an administrator: the status is an administration endpoint.
  private scriptingFor(admin: boolean): Observable<boolean> {
    return admin ? this.scripting.enabled() : of(false);
  }
}
