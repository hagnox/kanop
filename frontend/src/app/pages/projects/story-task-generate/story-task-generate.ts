// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDropdown,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { apiError, errorMessage } from '../../../core/api-error';
import { StoryTemplateApi } from '../../../core/backlog/story-template-api';
import { pluralKey } from '../../../core/i18n/plural';
import { ApplyTemplateResult, StoryTemplate } from '../../../model/story-template';

/** The toast after "Generate tasks": "2 tasks created, 1 skipped.", plural forms per language. */
export function generatedMessage(transloco: TranslocoService, result: ApplyTemplateResult): string {
  const created = result.created.length;
  const skipped = result.skipped.length;
  return transloco.translate('details.tasks.generated', {
    created: transloco.translate(pluralKey(transloco, 'details.tasks.createdCount', created), {
      count: created,
    }),
    skipped: transloco.translate(pluralKey(transloco, 'details.tasks.skippedCount', skipped), {
      count: skipped,
    }),
  });
}

/**
 * "Generate tasks" of a story: pick a story template (the one the story was created from by
 * default) and create its tasks. Hidden when the project has no template.
 */
@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiLabel,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-story-task-generate',
  styleUrl: './story-task-generate.scss',
  templateUrl: './story-task-generate.html',
})
export class StoryTaskGenerate {
  private readonly api = inject(StoryTemplateApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  /** Template the story was created from, pre-selected. */
  readonly templateId = input<number | null>(null);
  readonly generated = output<ApplyTemplateResult>();

  private readonly injector = inject(Injector);
  private readonly select = viewChild<ElementRef<HTMLInputElement>>('select');
  private loaded = false;
  private focusPending = false;
  protected readonly templates = signal<StoryTemplate[]>([]);
  protected readonly selected = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly ids = computed(() => this.templates().map((template) => template.id));
  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly label = computed(() => {
    this.translation();
    const templates = this.templates();
    return (id: number): string => {
      const template = templates.find((candidate) => candidate.id === id);
      return template
        ? this.transloco.translate('details.tasks.templateOption', {
            name: template.name,
            count: template.tasks.length,
          })
        : '';
    };
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.load(projectId));
    });
  }

  /** Called from the story menu: focuses the picker (which scrolls it into view), once loaded. */
  focus(): void {
    if (!this.loaded) {
      this.focusPending = true;
      return;
    }
    this.select()?.nativeElement.focus();
  }

  protected generate(): void {
    const templateId = this.selected();
    if (templateId === null || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.api.apply(this.projectId(), this.storyId(), templateId).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.notifications
          .open(generatedMessage(this.transloco, result), {
            appearance: result.created.length > 0 ? 'positive' : 'info',
          })
          .subscribe();
        this.generated.emit(result);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  private load(projectId: number): void {
    this.loaded = false;
    this.api.list(projectId).subscribe({
      next: (templates) => {
        this.templates.set(templates);
        const preferred = this.templateId();
        this.selected.set(
          templates.some((template) => template.id === preferred) ? preferred : null,
        );
        this.settle();
      },
      error: () => {
        this.templates.set([]);
        this.settle();
      },
    });
  }

  private settle(): void {
    this.loaded = true;
    if (this.focusPending) {
      this.focusPending = false;
      afterNextRender(() => this.focus(), { injector: this.injector });
    }
  }
}
