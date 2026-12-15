// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TUI_DARK_MODE,
  TuiButton,
  TuiDialogService,
  TuiLabel,
  TuiNotification,
  TuiTextfield,
  type TuiDialogContext,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiTextarea } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';
import { Observable, debounceTime } from 'rxjs';
import { apiError } from '../../../../../core/api-error';
import { confirmDiscard, guardDiscard } from '../../../../../core/discard-guard';
import { MermaidFailure, MermaidRenderer } from '../../../../../core/docs/mermaid-renderer';
import { PREVIEW_DELAY_MS } from '../doc-page-editor/doc-page-editor';

export interface DocMermaidDialogData {
  /** The diagram's source, without its fence. */
  readonly source: string;
  /** Saves a source; the dialog closes once it succeeds and stays open with the text otherwise. */
  readonly save: (source: string) => Observable<unknown>;
}

/**
 * The source of one mermaid diagram of a page, with a live preview, saved on its own. The preview
 * keeps the last drawing while the source does not parse, under a notice.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiLabel,
    TuiNotification,
    TuiTextarea,
    TuiTextfield,
  ],
  selector: 'kn-doc-mermaid-dialog',
  styleUrl: './doc-mermaid-dialog.scss',
  templateUrl: './doc-mermaid-dialog.html',
  // The width rule targets Taiga's dialog element, outside this component.
  encapsulation: ViewEncapsulation.None,
})
export class DocMermaidDialog {
  protected readonly context = injectContext<TuiDialogContext<boolean, DocMermaidDialogData>>();
  private readonly mermaid = inject(MermaidRenderer);
  private readonly dark = inject(TUI_DARK_MODE);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly textarea = viewChild<ElementRef<HTMLTextAreaElement>>('sourceField');

  protected readonly control = new FormControl(this.context.data.source, { nonNullable: true });
  private readonly source = toSignal(this.control.valueChanges, {
    initialValue: this.context.data.source,
  });
  protected readonly saving = signal(false);
  /** Why the last save failed: the page changed meanwhile, or another error. */
  protected readonly failure = signal<'conflict' | 'error' | null>(null);
  /** The last drawing of the source, kept while the source does not parse. */
  protected readonly image = signal<string | null>(null);
  /** Why the source as typed is not drawn; the preview then keeps the last drawing. */
  protected readonly drawFailure = signal<MermaidFailure['failure'] | null>(null);
  protected readonly previewMessages: Record<MermaidFailure['failure'], string> = {
    invalid: 'docs.mermaid.invalid',
    timeout: 'docs.mermaid.slow',
    unavailable: 'docs.mermaid.unavailable',
  };
  private readonly typed = toSignal(
    toObservable(this.source).pipe(debounceTime(PREVIEW_DELAY_MS)),
    { initialValue: this.context.data.source },
  );

  constructor() {
    guardDiscard(this.context, () => this.dirty());
    effect((onCleanup) => {
      const source = this.typed();
      const theme = this.dark() ? 'dark' : 'light';
      let current = true;
      onCleanup(() => (current = false));
      void untracked(() => this.mermaid.render(source, theme)).then((url) => {
        if (current) {
          this.drawFailure.set(typeof url === 'string' ? null : url.failure);
          if (typeof url === 'string') {
            this.image.set(url);
          }
        }
      });
    });
    // The caret starts on the first line: a long source would otherwise open scrolled to its end.
    afterNextRender(() => {
      const textarea = this.textarea()?.nativeElement;
      textarea?.setSelectionRange(0, 0);
      textarea?.scrollTo({ top: 0 });
    });
  }

  protected cancel(): void {
    if (!this.dirty()) {
      this.context.completeWith(false);
      return;
    }
    confirmDiscard(this.dialogs, this.transloco).subscribe((discard) => {
      if (discard) {
        this.context.completeWith(false);
      }
    });
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    if (!this.dirty()) {
      this.context.completeWith(false);
      return;
    }
    this.saving.set(true);
    this.failure.set(null);
    this.context.data.save(this.source()).subscribe({
      next: () => this.context.completeWith(true),
      error: (error: unknown) => {
        this.saving.set(false);
        this.failure.set(apiError(error).code === 'DOC_PAGE_CONFLICT' ? 'conflict' : 'error');
      },
    });
  }

  private dirty(): boolean {
    return this.source() !== this.context.data.source;
  }
}
