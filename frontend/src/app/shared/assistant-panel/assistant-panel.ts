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
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiLabel,
  TuiLoader,
  TuiNotification,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChip, TuiSkeleton, TuiTextarea } from '@taiga-ui/kit';
import { ASSISTANT_MESSAGE_MAX } from '../../model/assistant';
import { apiError, errorMessage } from '../../core/api-error';
import { confirmAction } from '../../core/confirm';
import { AssistantChat } from '../../core/assistant/assistant-chat';
import { AssistantContext } from '../../core/assistant/assistant-context';
import { ProjectContext } from '../../core/project/project-context';
import { ProjectRef } from '../../core/project/project-ref';
import { toolSubject, toolTargetId } from '../../core/assistant/assistant-items';
import { assistantLabels } from '../../core/assistant/assistant-labels';
import { ASSISTANT_SHORTCUT } from '../../core/assistant/assistant-panel-state';
import { DateTimePipe } from '../../core/i18n/date-time-pipe';
import { AssistantEntry } from './assistant-entry/assistant-entry';

type Notice = 'off' | 'notAllowed' | 'cap';

/** Example questions of the first open, put in the composer when chosen. */
const EXAMPLES = ['sprint', 'blocked', 'plan'] as const;

/**
 * The chat with the assistant: who it acts as, what it is told about the page (chips the user may
 * remove), the conversation as a log, and the composer. The conversation itself lives in
 * `AssistantChat`, so closing the panel keeps it.
 */
@Component({
  imports: [
    AssistantEntry,
    DateTimePipe,
    FormsModule,
    TranslocoPipe,
    TuiButton,
    TuiChip,
    TuiHint,
    TuiLabel,
    TuiLoader,
    TuiNotification,
    TuiSkeleton,
    TuiTextarea,
    TuiTextfield,
  ],
  selector: 'kn-assistant-panel',
  styleUrl: './assistant-panel.scss',
  templateUrl: './assistant-panel.html',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class AssistantPanel {
  /** Shown as a dialog over the page (below 1280 px): following a link closes it. */
  readonly overlay = input(false);
  readonly closed = output<void>();

  protected readonly chat = inject(AssistantChat);
  protected readonly context = inject(AssistantContext);
  private readonly projects = inject(ProjectContext);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly labels = assistantLabels();
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');

  protected readonly examples = EXAMPLES;
  protected readonly maxLength = ASSISTANT_MESSAGE_MAX;
  protected readonly titleId = 'kn-assistant-panel-title';
  protected readonly skeleton = 'x'.repeat(48);

  /** Project of the conversation, by key when it is the open one (else its id, through the redirect). */
  protected readonly itemsProject = computed<ProjectRef | null>(() => {
    const id = this.chat.conversation()?.projectId ?? this.context.projectId();
    const open = this.projects.project();
    return open !== null && open.id === id ? open.pkey : id;
  });

  protected readonly notice = computed<Notice | null>(() => {
    const status = this.chat.status();
    if (!status?.enabled) {
      return 'off';
    }
    if (status.projectAllowed === false && this.context.projectId() !== null) {
      return 'notAllowed';
    }
    return status.capReached ? 'cap' : null;
  });

  protected readonly empty = computed(
    () =>
      !this.chat.loading() &&
      !this.chat.loadFailed() &&
      this.chat.messages().length === 0 &&
      !this.chat.streaming(),
  );

  protected readonly canSend = computed(
    () =>
      this.notice() === null &&
      !this.chat.streaming() &&
      !this.chat.loading() &&
      this.chat.draft().trim().length > 0,
  );

  /** "Reading sprint 12…": the read the server runs now. */
  protected readonly runningLabel = computed(() => {
    const running = this.chat.running();
    if (!running) {
      return null;
    }
    const what = this.labels.subject(toolSubject(running.toolName));
    const id = toolTargetId(running.arguments);
    return id === null ? what : `${what} ${id}`;
  });

  protected readonly failureText = computed(() => {
    const failure = this.chat.failure();
    return failure ? errorMessage(this.transloco, failure.code) : null;
  });

  constructor() {
    effect(() => {
      this.context.projectId();
      untracked(() => this.chat.syncWithContext());
    });
    // New entries scroll into view, as in any chat.
    effect(() => {
      this.chat.messages();
      this.chat.running();
      this.chat.failure();
      afterNextRender(
        () => {
          const log = this.log()?.nativeElement;
          log?.scrollTo({ top: log.scrollHeight });
        },
        { injector: this.injector },
      );
    });
    // Full screen, the dialog's focus trap focuses itself in a microtask queued when it is created;
    // queuing ours after it leaves the focus in the composer.
    afterNextRender(() => queueMicrotask(() => this.focusComposer()));
  }

  focusComposer(): void {
    this.composer()?.nativeElement.focus({ preventScroll: true });
  }

  /** Enter sends, Shift+Enter starts a new line (and Enter while composing an IME word types). */
  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) {
      return;
    }
    event.preventDefault();
    this.send();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.send();
  }

  protected send(): void {
    if (this.canSend()) {
      this.chat.send();
    }
  }

  protected useExample(example: string): void {
    this.chat.draft.set(this.transloco.translate(`assistant.examples.${example}`));
    this.focusComposer();
  }

  /** `]` toggles the panel; in the composer it closes it only while nothing is typed. */
  protected onComposerKey(event: KeyboardEvent): void {
    if (
      event.key === ASSISTANT_SHORTCUT &&
      !this.chat.draft() &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      this.closed.emit();
    }
  }

  // The clicked button goes away with the state it belongs to: the focus goes to the composer.
  protected confirm(messageId: number): void {
    this.chat.confirm(messageId);
    this.focusComposer();
  }

  protected cancel(messageId: number): void {
    this.chat.cancel(messageId);
    this.focusComposer();
  }

  protected stop(): void {
    this.chat.stop();
    this.focusComposer();
  }

  protected retry(): void {
    this.chat.retry();
    this.focusComposer();
  }

  protected newConversation(): void {
    this.chat.newConversation();
    this.focusComposer();
  }

  protected deleteConversation(): void {
    const shown = this.chat.conversation();
    if (!shown) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'assistant.delete.title',
      'assistant.delete.content',
      { name: shown.title },
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.chat.delete().subscribe({
        next: () => {
          this.focusComposer();
          this.notifications
            .open(this.transloco.translate('assistant.delete.done'), { appearance: 'positive' })
            .subscribe();
        },
        error: (error: unknown) =>
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe(),
      }),
    );
  }

  protected followed(): void {
    if (this.overlay()) {
      this.closed.emit();
    }
  }

  /** Escape closes the panel, unless a dropdown or a dialog of it takes the key. */
  protected onEscape(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (event.defaultPrevented || target?.closest('[aria-expanded="true"], tui-dropdown')) {
      return;
    }
    event.preventDefault();
    this.closed.emit();
  }
}
