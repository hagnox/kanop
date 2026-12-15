// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Observable, catchError, of, tap } from 'rxjs';
import { Story, StoryState } from '../../model/backlog';
import { SprintState } from '../../model/planning';
import { Task } from '../../model/task';
import { Project, ProjectRole, ProjectType, projectTypeOf } from '../../model/project';
import { StoryActions, storyActions } from '../backlog/story-actions';
import {
  TaskActions,
  TaskScope,
  canCreateStoryTask,
  canCreateTask,
  taskActions,
} from '../board/task-rules';
import { Auth } from '../auth/auth';
import { ProjectApi } from './project-api';
import { ProjectRef, isProjectRef } from './project-ref';

@Service()
export class ProjectContext {
  private readonly api = inject(ProjectApi);
  private readonly auth = inject(Auth);

  readonly project = signal<Project | null>(null);
  readonly loading = signal(false);
  readonly notFound = signal(false);
  readonly failed = signal(false);

  /** Key of the loaded project, for page URLs (`/projects/KAN/...`). */
  readonly key = computed(() => this.project()?.pkey ?? null);
  readonly type = computed<ProjectType>(() => projectTypeOf(this.project()));
  readonly isScrum = computed(() => this.type() === 'SCRUM');
  readonly isKanban = computed(() => this.type() === 'KANBAN');
  readonly myRoles = computed<ProjectRole[]>(() => this.project()?.myRoles ?? []);
  readonly myId = computed(() => this.auth.me()?.id ?? null);
  private readonly admin = computed(() => this.auth.me()?.admin ?? false);
  private readonly owned = computed(() => this.project()?.owned ?? false);
  private readonly archived = computed(() => this.project()?.archived ?? false);

  readonly isProductOwner = computed(
    () => this.admin() || this.owned() || this.myRoles().includes('PRODUCT_OWNER'),
  );
  readonly isScrumMaster = computed(
    () => this.admin() || this.owned() || this.myRoles().includes('SCRUM_MASTER'),
  );
  readonly canWrite = computed(() => this.project() !== null && (!this.archived() || this.admin()));
  readonly canEdit = computed(() => this.canWrite() && this.isScrumMaster());
  /** Opening or closing the project to every signed-in user: the team owner or an admin only. */
  readonly canChangeVisibility = computed(() => this.canEdit() && (this.admin() || this.owned()));
  readonly canEditProductBacklog = computed(() => this.canWrite() && this.isProductOwner());
  readonly canArchive = computed(() => this.canEdit() && !this.archived());
  readonly canUnarchive = computed(() => this.admin() && this.archived());
  readonly canDelete = computed(() => this.project() !== null && (this.admin() || this.owned()));
  readonly canManageMembers = this.canEdit;
  readonly canLeave = computed(() => this.myRoles().length > 0 && !this.owned());

  /** Admin, team owner or holder of a role: reads the project without `?watch=` on events. */
  readonly member = computed(() => this.admin() || this.owned() || this.myRoles().length > 0);
  readonly canCreateStory = computed(() => this.canWrite() && this.member());
  readonly canComment = this.canCreateStory;
  readonly canManageBacklog = this.canEditProductBacklog;
  readonly canManageFeatures = this.canEditProductBacklog;
  readonly canTeamWrite = computed(
    () =>
      this.canWrite() &&
      (this.isProductOwner() || this.isScrumMaster() || this.myRoles().includes('TEAM_MEMBER')),
  );
  readonly canEstimate = this.canTeamWrite;
  readonly canManageAcceptanceTests = this.canTeamWrite;
  readonly canPlan = computed(
    () => this.canWrite() && (this.isProductOwner() || this.isScrumMaster()),
  );
  readonly canManageReleases = this.canPlan;
  readonly canManageSprints = this.canPlan;
  readonly canPlanStories = this.canPlan;

  readonly canWriteTasks = this.canTeamWrite;
  /** Adding and deleting files attached to work items. */
  readonly canAttach = this.canTeamWrite;
  readonly canMoveKanbanStories = this.canTeamWrite;
  /** Board columns are project settings: Scrum Master, owner or admin. */
  readonly canConfigureBoards = this.canEdit;
  /** Story templates: Product Owner or Scrum Master (backend `poOrSmWritable`). */
  readonly canManageStoryTemplates = this.canPlan;
  /** Release and sprint notes templates: Product Owner or Scrum Master (backend `poOrSmWritable`). */
  readonly canManageNotesTemplates = this.canPlan;
  /** The project's tag catalogue: Product Owner or Scrum Master (backend `poOrSmWritable`, usage `isPoOrSm`). */
  readonly canManageTags = this.canPlan;
  /** Forge connections and reference settings are read and written by PO / SM only. */
  readonly canViewScmSettings = computed(() => this.isProductOwner() || this.isScrumMaster());
  readonly canManageScm = this.canPlan;
  /** The project export (backend `isPoOrSm`): archived projects included. */
  readonly canExport = this.canViewScmSettings;
  /** Linked repositories and development links are read by every member (not by visitors). */
  readonly canViewRepositories = this.member;
  /** Apps are switched by PO / SM (backend `poOrSmWritable`), read by every reader. */
  readonly canManageApps = this.canPlan;
  /** Project preferences: read by every reader, changed by PO / SM (backend `poOrSmWritable`). */
  readonly canManagePreferences = this.canPlan;
  /** Planning poker votes are read by the Scrum Team only (PO, SM, developers), not stakeholders. */
  readonly inScrumTeam = computed(
    () => this.isProductOwner() || this.isScrumMaster() || this.myRoles().includes('TEAM_MEMBER'),
  );
  /** Opening, revealing and closing a vote: PO / SM (backend `poOrSmWritable`). */
  readonly canFacilitatePoker = this.canPlan;
  /** Playing a card: Scrum Master and developers (backend `teamWritable`). */
  readonly canVotePoker = computed(
    () => this.canWrite() && (this.isScrumMaster() || this.myRoles().includes('TEAM_MEMBER')),
  );
  private readonly activeApps = computed(
    () => new Set((this.project()?.apps ?? []).filter((app) => app.active).map((app) => app.id)),
  );

  /** The app acts in the open project: enabled. Its screens show only then. */
  isAppActive(appId: string): boolean {
    return this.activeApps().has(appId);
  }

  taskActions(task: Task, scope: TaskScope): TaskActions {
    return taskActions(task, scope, {
      userId: this.auth.me()?.id ?? null,
      write: this.canTeamWrite(),
      poOrSm: this.isProductOwner() || this.isScrumMaster(),
      admin: this.admin(),
    });
  }

  canCreateTask(sprintState: SprintState | null, storyState: StoryState | null): boolean {
    return canCreateTask(sprintState, storyState, this.canTeamWrite());
  }

  canCreateStoryTask(sprintState: SprintState | null, storyState: StoryState | null): boolean {
    return canCreateStoryTask(sprintState, storyState, this.canTeamWrite());
  }

  storyActions(story: Story): StoryActions {
    const creatorId = story.creator?.id ?? null;
    return storyActions(story, {
      canWrite: this.canWrite(),
      productOwner: this.isProductOwner(),
      team: this.canTeamWrite(),
      creator: creatorId !== null && creatorId === (this.auth.me()?.id ?? null),
      scrum: this.isScrum(),
    });
  }

  /** Keeps the project already loaded for this key or id (route guards run before the layout loads it). */
  ensureLoaded(ref: ProjectRef): Observable<Project | null> {
    const current = this.project();
    return current && isProjectRef(current, ref) ? of(current) : this.load(ref);
  }

  load(ref: ProjectRef): Observable<Project | null> {
    this.clear();
    this.loading.set(true);
    return this.api.get(ref).pipe(
      tap((project) => {
        this.project.set(project);
        this.loading.set(false);
      }),
      catchError((error: unknown) => {
        this.loading.set(false);
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.notFound.set(true);
        } else {
          this.failed.set(true);
        }
        return of(null);
      }),
    );
  }

  set(project: Project): void {
    this.project.set(project);
  }

  clear(): void {
    this.project.set(null);
    this.notFound.set(false);
    this.failed.set(false);
    this.loading.set(false);
  }
}
