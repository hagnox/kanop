// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { EMPTY, Observable, defer, tap } from 'rxjs';
import { DrawioSettings } from '../../../../../core/docs/drawio-settings';
import { DocContainer } from '../../../../../core/docs/doc-container';
import { DocTarget } from '../../../../../core/docs/doc-target';
import { DocAttachment } from '../../../../../model/doc';
import { DocDrawioDialog, DocDrawioDialogData } from './doc-drawio-dialog/doc-drawio-dialog';

const DIALOG = new PolymorpheusComponent(DocDrawioDialog);

/** A diagram to draw: a new one (`attachment` null) saved under `name`, or a stored one. */
export interface DrawioRequest {
  target: DocTarget;
  pageId: number;
  attachment: DocAttachment | null;
  name: string;
}

/**
 * Opens the draw.io editor for every place that offers it (editor toolbar, attachments panel).
 * Diagrams can be drawn while draw.io is on (`kanop.docs.drawio.url`) and the doc-diagrams app is
 * active in the project (spaces have no apps: no draw.io there).
 * Provided by the docs layout.
 */
@Injectable()
export class DrawioEditor {
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly settings = inject(DrawioSettings);
  private readonly container = inject(DocContainer);

  /** draw.io's origin while diagrams can be drawn, else null. */
  readonly origin = computed(() => (this.container.diagrams() ? this.settings.origin() : null));

  ensureLoaded(): void {
    this.settings.ensureLoaded();
  }

  /**
   * Emits the stored attachment on each save and completes when the editor is closed, after a
   * notification naming the saved diagram. Completes at once while diagrams cannot be drawn.
   */
  open(request: DrawioRequest): Observable<DocAttachment> {
    return defer(() => {
      const origin = this.origin();
      if (origin === null) {
        return EMPTY;
      }
      const data: DocDrawioDialogData = { ...request, origin };
      let saved: DocAttachment | null = null;
      return this.dialogs
        .open<DocAttachment>(DIALOG, {
          appearance: 'fullscreen kn-drawio',
          closable: false,
          dismissible: false,
          data,
        })
        .pipe(
          tap({
            next: (attachment) => (saved = attachment),
            complete: () => {
              if (saved) {
                const key = request.attachment ? 'docs.drawio.updated' : 'docs.drawio.inserted';
                this.notify(key, saved.name);
              }
            },
          }),
        );
    });
  }

  private notify(key: string, name: string): void {
    this.notifications
      .open(this.transloco.translate(key, { name }), { appearance: 'positive' })
      .subscribe();
  }
}
