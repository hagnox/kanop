// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiError, TuiInput, TuiLabel, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';
import { DocAttachment, DocPage, DocReference } from '../../../../../model/doc';
import { DocPageEditor } from '../doc-page-editor/doc-page-editor';
import { SectionAddDraft, addSpot, sectionMarkdown } from '../doc-section-drafts';
import { DocSectionFrame } from '../doc-section-frame/doc-section-frame';

/** The server refuses longer headings. */
export const SECTION_HEADING_MAX = 255;
const LEVELS = [1, 2, 3, 4, 5, 6] as const;
let nextId = 0;

/**
 * A new section written at its place in the page: heading, level and text, with a preview of what
 * will be added. Its fields live in the draft, so that the page can save it or count it as unsaved.
 */
@Component({
  imports: [
    DocPageEditor,
    DocSectionFrame,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiError,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiSegmented,
    TuiTextfield,
  ],
  selector: 'kn-doc-section-add-editor',
  styleUrl: './doc-section-add-editor.scss',
  templateUrl: './doc-section-add-editor.html',
  host: {
    role: 'group',
    '[attr.aria-labelledby]': "uid + '-title'",
    '[attr.data-testid]': "'kn-doc-section-add-' + spot()",
    '(keydown.escape)': 'cancel.emit()',
  },
})
export class DocSectionAddEditor implements OnInit {
  private readonly transloco = inject(TranslocoService);

  readonly draft = input.required<SectionAddDraft>();
  /** Where the section goes, as the editor's title. */
  readonly label = input.required<string>();
  readonly page = input.required<DocPage>();
  readonly references = input<readonly DocReference[]>([]);
  readonly attachmentUrl = input<((id: number) => string) | null>(null);
  readonly attachments = model<readonly DocAttachment[]>([]);
  readonly save = output<void>();
  readonly cancel = output<void>();
  readonly picked = output<DocReference>();

  protected readonly uid = `kn-doc-section-add-${++nextId}`;
  protected readonly spot = computed(() => addSpot(this.draft().target));
  protected readonly levels = LEVELS;
  protected readonly headingMax = SECTION_HEADING_MAX;
  protected readonly headingControl = new FormControl('', { nonNullable: true });
  private readonly headingInput = viewChild.required<ElementRef<HTMLInputElement>>('headingInput');

  /** The heading as it will be written, shown above the text in the preview. */
  protected readonly lead = computed(() =>
    sectionMarkdown({ heading: this.draft().heading(), level: this.draft().level(), text: '' }),
  );
  protected readonly headingError = computed(() =>
    this.draft().submitted() && !this.draft().heading().trim()
      ? this.transloco.translate('docs.addSection.headingRequired')
      : null,
  );

  constructor() {
    this.headingControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((heading) => this.draft().heading.set(heading));
  }

  ngOnInit(): void {
    this.headingControl.setValue(this.draft().heading(), { emitEvent: false });
  }

  protected submit(): void {
    this.draft().submitted.set(true);
    if (!this.draft().heading().trim()) {
      this.headingInput().nativeElement.focus();
      return;
    }
    this.save.emit();
  }
}
