// SPDX-License-Identifier: AGPL-3.0-only
import { Signal, Type } from '@angular/core';
import { Observable } from 'rxjs';
import { KanopEvent } from '../../model/event';
import { ProjectType } from '../../model/project';
import { PageCrumb } from '../../shared/page-header/page-header';
import { DocTarget } from './doc-target';

/**
 * The project or documentation space whose pages the docs screens show. The docs layout of a
 * project and the one of a space each provide their own, so the tree, the page, its panels and
 * the dialogs are the same components in both.
 */
export abstract class DocContainer {
  /** Picks the texts that name the container (empty states). */
  abstract readonly kind: 'project' | 'space';
  /** Null while the project or the space is loading. */
  abstract readonly target: Signal<DocTarget | null>;
  /** Router commands of the docs home: `['/projects', 'KAN', 'docs']`, `['/spaces', 'HB']`. */
  abstract readonly home: Signal<readonly (string | number)[] | null>;
  /** Key of the page references (`KAN` in `KAN-D4`). */
  abstract readonly key: Signal<string | null>;
  /** Title of the docs header; null for the project window's own name. */
  abstract readonly heading: Signal<string | null>;
  /** Breadcrumb levels of the docs header. */
  abstract readonly crumbs: Signal<readonly PageCrumb[]>;
  /** Extra actions of the docs header (a space's members and settings). */
  abstract readonly headerActions: Type<unknown> | null;
  abstract readonly canWrite: Signal<boolean>;
  abstract readonly canComment: Signal<boolean>;
  /** Archived project: read only for everyone but administrators. */
  abstract readonly archived: Signal<boolean>;
  /** Pages linked to code and their reviews (projects with the app on). */
  abstract readonly codeLinks: Signal<boolean>;
  /** draw.io diagrams (projects with the app on). */
  abstract readonly diagrams: Signal<boolean>;
  /** Type written into the references of its pages (a space's pages open like a Scrum project's). */
  abstract readonly projectType: Signal<ProjectType>;

  /**
   * Hands `handle` the events of the container (of `entity` only) plus every `reset`, for the
   * life of the caller. Call it in an injection context.
   */
  abstract onEvents(entity: string, handle: (event: KanopEvent, target: DocTarget) => void): void;

  /** Display name of an event's author, null when unknown. */
  abstract actorName(actorId: number | null): Observable<string | null>;
}
