// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Observable, filter, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { discardGuardOptions } from '../../../core/discard-guard';
import { DocApi } from '../../../core/docs/doc-api';
import { DocContainer } from '../../../core/docs/doc-container';
import { DocPageMoveRequest, DocPageNode } from '../../../model/doc';
import { DocMoveData, DocMoveDialog } from './doc-move-dialog/doc-move-dialog';
import { DocTitleData, DocTitleDialog } from './doc-title-dialog/doc-title-dialog';
import { descendantIds, nodeOf } from './doc-tree-model';
import { DocTreeStore } from './doc-tree-store';

const TITLE_DIALOG = new PolymorpheusComponent(DocTitleDialog);
const MOVE_DIALOG = new PolymorpheusComponent(DocMoveDialog);

/**
 * What a writer does to the tree: create, rename, move and delete pages. Each action asks what it
 * needs in a dialog, calls the server and updates the store; the other users' trees follow
 * through the `docPage` events.
 */
const DIALOG_TITLE_MAX = 40;

/** A page title cut for a dialog heading: titles go up to 255 characters, often without spaces. */
export function brief(title: string): string {
  return title.length > DIALOG_TITLE_MAX ? `${title.slice(0, DIALOG_TITLE_MAX - 1)}…` : title;
}

@Injectable()
export class DocTreeActions {
  private readonly api = inject(DocApi);
  private readonly store = inject(DocTreeStore);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly container = inject(DocContainer);

  /** A new page at the end of the top level, or of the sub-pages of `parent`; then opens it. */
  create(parent: DocPageNode | null): void {
    const target = this.store.target();
    if (target === null) {
      return;
    }
    const label = parent
      ? this.transloco.translate('docs.tree.createSubTitle', { parent: brief(parent.title) })
      : this.transloco.translate('docs.tree.createTitle');
    this.askTitle(label, '', 'docs.tree.create')
      .pipe(
        switchMap((title) => this.api.createPage(target, { title, parentId: parent?.id ?? null })),
      )
      .subscribe({
        next: (page) => {
          this.store.upsert(nodeOf(page));
          if (parent) {
            this.store.setExpanded(parent.id, true);
          }
          this.notify('docs.tree.created', { title: page.title });
          this.open([page.id]);
        },
        error: (error: unknown) =>
          this.fail('docs.tree.createFailed', error, { DOC_QUOTA_EXCEEDED: 'docs.tree.pageQuota' }),
      });
  }

  /** The title is saved with the current body, as a new version of the page. */
  rename(page: DocPageNode): void {
    const target = this.store.target();
    if (target === null) {
      return;
    }
    const label = this.transloco.translate('docs.tree.renameTitle', { title: brief(page.title) });
    this.askTitle(label, page.title, 'common.save')
      .pipe(
        filter((title) => title !== page.title),
        switchMap((title) =>
          this.api.getPage(target, page.id).pipe(
            switchMap((current) =>
              this.api.updatePage(target, page.id, {
                title,
                body: current.body,
                baseVersion: current.version,
              }),
            ),
          ),
        ),
      )
      .subscribe({
        next: (saved) => {
          this.store.upsert(nodeOf(saved));
          this.notify('docs.tree.renamed', { title: saved.title });
        },
        error: (error: unknown) => this.fail('docs.tree.renameFailed', error),
      });
  }

  /** The "Move to" dialog, for the keyboard and small screens. */
  moveTo(page: DocPageNode): void {
    this.dialogs
      .open<DocPageMoveRequest>(MOVE_DIALOG, {
        label: this.transloco.translate('docs.tree.moveTitle', { title: brief(page.title) }),
        size: 's',
        data: { pages: this.store.pages(), page } satisfies DocMoveData,
      })
      .subscribe((request) => this.move(page, request));
  }

  /** Shown at once, then confirmed by the server; on failure the tree is read again. */
  move(page: DocPageNode, request: DocPageMoveRequest): void {
    const target = this.store.target();
    if (target === null) {
      return;
    }
    this.store.move(page.id, request);
    if (request.parentId !== null) {
      this.store.setExpanded(request.parentId, true);
    }
    this.api.movePage(target, page.id, request).subscribe({
      next: () => {
        const parent = request.parentId === null ? null : this.store.find(request.parentId);
        this.notify(parent ? 'docs.tree.movedUnder' : 'docs.tree.movedTop', {
          title: page.title,
          parent: parent?.title ?? '',
        });
      },
      error: (error: unknown) => {
        this.fail('docs.tree.moveFailed', error);
        this.store.load(target);
      },
    });
  }

  /** Deletes the page with its sub-pages after a confirmation naming them. */
  delete(page: DocPageNode): void {
    const target = this.store.target();
    if (target === null) {
      return;
    }
    const gone = descendantIds(this.store.pages(), page.id);
    const count = gone.size;
    gone.add(page.id);
    confirmAction(
      this.dialogs,
      this.transloco,
      'docs.tree.deleteTitle',
      count === 0 ? 'docs.tree.deleteContent' : 'docs.tree.deleteContentTree',
      { reference: page.reference, title: page.title, count: String(count) },
      'common.delete',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.deletePage(target, page.id)))
      .subscribe({
        next: () => {
          const selected = this.store.selectedId();
          this.store.remove(page.id);
          this.notify('docs.tree.deleted', { title: page.title });
          if (selected !== null && gone.has(selected)) {
            this.open([]);
          }
        },
        error: (error: unknown) => {
          this.fail('docs.tree.deleteFailed', error);
          this.store.load(target);
        },
      });
  }

  private askTitle(label: string, title: string, submitKey: string): Observable<string> {
    return this.dialogs.open<string>(TITLE_DIALOG, {
      label,
      size: 's',
      data: { title, submitKey } satisfies DocTitleData,
      ...discardGuardOptions(this.dialogs, this.transloco),
    });
  }

  /** A page of the docs (`[pageId]`), or their home (`[]`). */
  private open(path: readonly number[]): void {
    const home = this.container.home();
    if (home) {
      void this.router.navigate([...home, ...path]);
    }
  }

  private notify(key: string, params: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  /** `messages`: a text of this action for an error code, instead of the common one. */
  private fail(labelKey: string, error: unknown, messages: Record<string, string> = {}): void {
    const code = apiError(error).code;
    const message = messages[code];
    this.notifications
      .open(message ? this.transloco.translate(message) : errorMessage(this.transloco, code), {
        appearance: 'negative',
        label: this.transloco.translate(labelKey),
      })
      .subscribe();
  }
}
