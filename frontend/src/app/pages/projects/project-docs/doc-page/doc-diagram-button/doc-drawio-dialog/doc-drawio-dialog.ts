// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TUI_DARK_MODE,
  TuiButton,
  type TuiDialogContext,
  TuiDialogService,
  TuiLoader,
  TuiNotification,
} from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { apiError, errorMessage } from '../../../../../../core/api-error';
import { confirmAction } from '../../../../../../core/confirm';
import { DocTarget } from '../../../../../../core/docs/doc-target';
import { DocApi } from '../../../../../../core/docs/doc-api';
import {
  DrawioAction,
  DrawioMessage,
  diagramSource,
  drawioEmbedUrl,
  drawioMessage,
  exportedSvg,
  postToDrawio,
} from '../../../../../../core/docs/drawio-protocol';
import { LANGUAGES, Language } from '../../../../../../core/i18n/language';
import { DOC_ATTACHMENT_MAX_BYTES, DocAttachment } from '../../../../../../model/doc';

export interface DocDrawioDialogData {
  target: DocTarget;
  pageId: number;
  /** The configured draw.io origin: the frame's address and the only origin listened to. */
  origin: string;
  /** The diagram to edit; null draws a new one. */
  attachment: DocAttachment | null;
  /** File name of a new diagram. */
  name: string;
}

/** Time for the editor to say it is ready before the dialog says it may be unreachable. */
export const DRAWIO_START_TIMEOUT_MS = 30_000;

type Phase = 'reading' | 'unreadable' | 'starting' | 'ready';

/**
 * draw.io in a full-screen dialog. Every save is exported as a `.drawio.svg` and stored as the
 * page's attachment (added the first time, replaced afterwards); the dialog emits the stored
 * attachment after each save and completes when it closes.
 */
@Component({
  imports: [TranslocoPipe, TuiAutoFocus, TuiButton, TuiLoader, TuiNotification],
  selector: 'kn-doc-drawio-dialog',
  styleUrl: './doc-drawio-dialog.scss',
  templateUrl: './doc-drawio-dialog.html',
  // The full-screen dialog's own width and padding are set on the Taiga host (`tui-dialog`).
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'kn-drawio-dialog',
    '(window:message)': 'onMessage($event)',
    // Keys typed in the frame stay in draw.io; Escape on Kanop's bar closes like Close.
    '(keydown.escape)': 'close()',
  },
})
export class DocDrawioDialog {
  private readonly http = inject(HttpClient);
  private readonly api = inject(DocApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dark = inject(TUI_DARK_MODE);
  protected readonly context =
    injectContext<TuiDialogContext<DocAttachment, DocDrawioDialogData>>();
  private readonly data = this.context.data;

  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  protected readonly phase = signal<Phase>(this.data.attachment ? 'reading' : 'starting');
  protected readonly unreachable = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly attachment = signal<DocAttachment | null>(this.data.attachment);
  protected readonly name = computed(() => this.attachment()?.name ?? this.data.name);
  /** Changed since the last save: draw.io's autosave events only signal it, nothing is stored. */
  private dirty = false;
  private exitAfterSave = false;
  private source = '';

  /**
   * Built from the administrator's draw.io origin only (no user input reaches it), which is also
   * the CSP `frame-src` source: Angular asks for a trusted resource URL on an iframe `src`.
   */
  protected readonly src: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
    drawioEmbedUrl(this.data.origin, this.language(), this.dark()),
  );

  constructor() {
    const timer = setTimeout(() => {
      if (this.phase() !== 'ready') {
        this.unreachable.set(true);
      }
    }, DRAWIO_START_TIMEOUT_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    const stored = this.data.attachment;
    if (stored) {
      this.http.get(stored.contentUrl, { responseType: 'text' }).subscribe({
        next: (svg) => {
          const xml = diagramSource(svg);
          if (xml === null) {
            this.phase.set('unreadable');
            return;
          }
          this.source = xml;
          this.phase.set('starting');
        },
        error: () => this.phase.set('unreadable'),
      });
    }
  }

  protected onMessage(event: MessageEvent): void {
    const message = drawioMessage(
      event,
      this.data.origin,
      this.frame()?.nativeElement.contentWindow,
    );
    if (message) {
      this.handle(message);
    }
  }

  protected close(): void {
    if (!this.dirty) {
      this.context.$implicit.complete();
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'docs.drawio.discardTitle',
      'docs.drawio.discardConfirm',
      undefined,
      'docs.drawio.discard',
      'primary-destructive',
    ).subscribe(() => this.context.$implicit.complete());
  }

  private handle(message: DrawioMessage): void {
    switch (message.event) {
      case 'init':
        this.unreachable.set(false);
        this.phase.set('ready');
        this.post({ action: 'load', xml: this.source, autosave: 1, title: this.name() });
        return;
      case 'autosave':
        this.dirty = true;
        return;
      case 'save':
        if (!this.saving()) {
          this.exitAfterSave = message.exit;
          this.saving.set(true);
          this.error.set(null);
          this.post({ action: 'export', format: 'xmlsvg', spinKey: 'saving' });
        }
        return;
      case 'export':
        if (this.saving()) {
          this.store(message.data);
        }
        return;
      case 'exit':
        this.dirty = this.dirty || message.modified;
        this.close();
        return;
      case 'load':
        return;
    }
  }

  private store(data: string): void {
    const file = exportedSvg(data, DOC_ATTACHMENT_MAX_BYTES);
    if (!file) {
      this.failed(this.transloco.translate('docs.drawio.exportFailed'));
      return;
    }
    const current = this.attachment();
    const { target, pageId } = this.data;
    const request = current
      ? this.api.replaceAttachment(target, current.id, file)
      : this.api.addAttachment(target, pageId, file, 'DRAWIO', this.data.name);
    request.subscribe({
      next: (attachment) => {
        this.saving.set(false);
        this.attachment.set(attachment);
        this.dirty = false;
        this.context.$implicit.next(attachment);
        if (this.exitAfterSave) {
          this.context.$implicit.complete();
          return;
        }
        this.post({
          action: 'status',
          message: this.transloco.translate('docs.drawio.saved'),
          modified: false,
        });
      },
      error: (error: unknown) => this.failed(errorMessage(this.transloco, apiError(error).code)),
    });
  }

  private failed(message: string): void {
    this.saving.set(false);
    this.exitAfterSave = false;
    this.error.set(message);
    this.post({ action: 'status', message, modified: true });
  }

  private post(action: DrawioAction): void {
    const frame = this.frame()?.nativeElement.contentWindow;
    if (frame) {
      postToDrawio(frame, this.data.origin, action);
    }
  }

  private language(): Language {
    const active = this.transloco.getActiveLang();
    return LANGUAGES.find((language) => language === active) ?? 'en';
  }
}
