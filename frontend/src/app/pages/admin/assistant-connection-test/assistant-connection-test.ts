// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { AssistantAdminApi } from '../../../core/admin/assistant-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { AssistantConnectionResult, AssistantSettings } from '../../../model/assistant';

type Shown = { ok: boolean; text: string };

/**
 * "Test connection" and its result beside the button. The server tests the saved settings, so the
 * button waits for a save while the form has changes, and a new save clears the last result.
 */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiButtonLoading, TuiIcon],
  selector: 'kn-assistant-connection-test',
  styleUrl: './assistant-connection-test.scss',
  templateUrl: './assistant-connection-test.html',
})
export class AssistantConnectionTest {
  private readonly api = inject(AssistantAdminApi);
  private readonly transloco = inject(TranslocoService);

  readonly settings = input.required<AssistantSettings>();
  /** The form differs from the saved settings. */
  readonly unsaved = input(false);

  protected readonly testing = signal(false);
  protected readonly result = signal<Shown | null>(null);

  /** Why the button cannot test now, as a translation key, or null. */
  protected readonly blocked = computed(() => {
    if (!this.settings().provider) {
      return 'admin.assistant.test.notConfigured';
    }
    return this.unsaved() ? 'admin.assistant.test.saveFirst' : null;
  });

  constructor() {
    // A result belongs to the settings it tested: a save, or changes not saved yet, make it stale.
    effect(() => {
      this.settings();
      this.unsaved();
      this.result.set(null);
    });
  }

  protected run(): void {
    if (this.blocked() || this.testing()) {
      return;
    }
    this.testing.set(true);
    this.result.set(null);
    this.api.test().subscribe({
      next: (result) => {
        this.testing.set(false);
        this.result.set({ ok: result.ok, text: this.describe(result) });
      },
      error: (error: unknown) => {
        this.testing.set(false);
        this.result.set({
          ok: false,
          text: errorMessage(this.transloco, apiError(error).code),
        });
      },
    });
  }

  private describe(result: AssistantConnectionResult): string {
    const outcome = this.transloco.translate(`admin.assistant.test.outcome.${result.outcome}`);
    const details = [
      result.providerStatus === null ? null : `HTTP ${result.providerStatus}`,
      result.providerCode,
    ].filter((part): part is string => !!part);
    return result.ok || details.length === 0 ? outcome : `${outcome} (${details.join(', ')})`;
  }
}
