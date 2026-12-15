// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { errorMessage } from '../../../core/api-error';
import { TuiIcon, TuiLink } from '@taiga-ui/core';
import { TuiMessage } from '@taiga-ui/kit';
import { AssistantMessage } from '../../../model/assistant';
import {
  assistantItemLinks,
  isDeletion,
  parseObject,
  toolSubject,
} from '../../../core/assistant/assistant-items';
import { assistantLabels } from '../../../core/assistant/assistant-labels';
import { ProjectRef } from '../../../core/project/project-ref';
import { MarkdownView } from '../../markdown-view/markdown-view';
import { AssistantConfirmation } from '../assistant-confirmation/assistant-confirmation';

type ToolOutcome = 'read' | 'done' | 'cancelled' | 'refused' | 'failed';

const DETAIL_MAX = 300;

/** One message of the conversation: the user's, the assistant's, or a tool it used. */
@Component({
  imports: [
    AssistantConfirmation,
    MarkdownView,
    RouterLink,
    TranslocoPipe,
    TuiIcon,
    TuiLink,
    TuiMessage,
  ],
  selector: 'kn-assistant-entry',
  styleUrl: './assistant-entry.scss',
  templateUrl: './assistant-entry.html',
})
export class AssistantEntry {
  readonly message = input.required<AssistantMessage>();
  /** Project of the conversation, where the items it names are opened. */
  readonly project = input<ProjectRef | null>(null);
  readonly busy = input(false);
  readonly confirmed = output<number>();
  readonly cancelled = output<number>();
  /** An item link was followed. */
  readonly opened = output<void>();

  private readonly labels = assistantLabels();
  private readonly transloco = inject(TranslocoService);

  protected readonly waiting = computed(() => {
    const state = this.message().confirmation;
    return state === 'PENDING' || state === 'RUNNING';
  });

  protected readonly outcome = computed<ToolOutcome>(() => {
    const message = this.message();
    if (message.confirmation === 'CANCELLED') {
      return 'cancelled';
    }
    if (message.toolError) {
      return message.content?.startsWith('FORBIDDEN') ? 'refused' : 'failed';
    }
    return message.confirmation === 'CONFIRMED' ? 'done' : 'read';
  });

  protected readonly icon = computed(() => {
    switch (this.outcome()) {
      case 'read':
        return '@tui.eye';
      case 'done':
        return isDeletion(this.message().toolName) ? '@tui.trash-2' : '@tui.check';
      case 'cancelled':
        return '@tui.circle-x';
      default:
        return '@tui.triangle-alert';
    }
  });

  protected readonly label = computed(() => {
    const name = this.message().toolName ?? '';
    return this.outcome() === 'read'
      ? this.labels.subject(toolSubject(name))
      : this.labels.tool(name);
  });

  /** What went wrong, as the tool said it (FORBIDDEN: ...), cut short. */
  protected readonly detail = computed(() => {
    const outcome = this.outcome();
    const content = this.message().content;
    if ((outcome !== 'refused' && outcome !== 'failed') || !content) {
      return null;
    }
    // A failure stored as an error body ({"code": ...}) reads as the same message as elsewhere.
    const code = parseObject(content)?.['code'];
    if (typeof code === 'string') {
      return errorMessage(this.transloco, code);
    }
    const text = content.replace(/^[A-Z_]+:\s*/, '');
    return text.length > DETAIL_MAX ? `${text.slice(0, DETAIL_MAX - 1)}…` : text;
  });

  protected readonly links = computed(() =>
    this.outcome() === 'cancelled' ? [] : assistantItemLinks(this.message(), this.project()),
  );
}
