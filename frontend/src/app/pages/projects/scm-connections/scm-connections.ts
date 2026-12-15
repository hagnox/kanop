// SPDX-License-Identifier: AGPL-3.0-only
import { Component, ElementRef, Injector, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiIcon,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { restoreFocus } from '../../../core/focus';
import { ScmApi } from '../../../core/scm/scm-api';
import { scmErrorTarget } from '../../../core/scm/scm-errors';
import { FORGE_ICON, ScmConnection } from '../../../model/scm';
import { ScmAccounts } from '../scm-accounts/scm-accounts';
import { ScmConnectionForm } from '../scm-connection-form/scm-connection-form';
import { ScmWebhookSetup } from '../scm-webhook-setup/scm-webhook-setup';

/** "New" or the connection being edited; null when no form is open. */
type Editing = { kind: 'new' } | { kind: 'edit'; connection: ScmConnection } | null;

/** Forge connections of the project: list, create, edit, delete and the webhook setup help. */
@Component({
  imports: [
    ScmAccounts,
    ScmConnectionForm,
    ScmWebhookSetup,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiHint,
    TuiIcon,
  ],
  selector: 'kn-scm-connections',
  styleUrl: './scm-connections.scss',
  templateUrl: './scm-connections.html',
})
export class ScmConnections {
  private readonly api = inject(ScmApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly projectId = input.required<number>();
  readonly connections = input.required<ScmConnection[]>();
  readonly editable = input(false);
  /** The list changed on the server: the owner reloads it. */
  readonly changed = output<void>();
  readonly sectionError = output<string>();

  protected readonly icon = FORGE_ICON;
  protected readonly editing = signal<Editing>(null);
  /** Connection whose webhook setup help is unfolded. */
  protected readonly setupId = signal<number | null>(null);
  protected readonly accountsId = signal<number | null>(null);

  protected isEdited(connection: ScmConnection): boolean {
    const editing = this.editing();
    return editing?.kind === 'edit' && editing.connection.id === connection.id;
  }

  /** The edited connection as the form last saved it (it carries secretsCleared), else the listed one. */
  protected edited(connection: ScmConnection): ScmConnection {
    const editing = this.editing();
    return editing?.kind === 'edit' ? editing.connection : connection;
  }

  protected toggleAccounts(connection: ScmConnection): void {
    this.accountsId.update((id) => (id === connection.id ? null : connection.id));
  }

  protected toggleSetup(connection: ScmConnection): void {
    this.setupId.update((id) => (id === connection.id ? null : connection.id));
  }

  /** Secrets deleted by a new address: the form stays open on the saved connection to enter them again. */
  protected onSaved(saved: ScmConnection): void {
    this.editing.set(saved.secretsCleared ? { kind: 'edit', connection: saved } : null);
    this.changed.emit();
  }

  /** The form is gone: the focus returns to the control that opened it. */
  protected onCancelled(): void {
    const editing = this.editing();
    this.editing.set(null);
    restoreFocus(this.injector, this.host, [
      editing?.kind === 'edit' ? `kn-scm-connection-${editing.connection.id}-edit` : 'kn-scm-new',
    ]);
  }

  protected remove(connection: ScmConnection): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'scm.connections.deleteTitle',
      'scm.connections.deleteConfirm',
      { name: connection.name },
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.api.deleteConnection(this.projectId(), connection.id).subscribe({
        next: () => {
          if (this.isEdited(connection)) {
            this.editing.set(null);
          }
          this.notifications
            .open(this.transloco.translate('scm.connections.deleted'), { appearance: 'positive' })
            .subscribe();
          this.changed.emit();
          restoreFocus(this.injector, this.host, ['kn-scm-new']);
        },
        error: (error: unknown) => {
          const { code } = apiError(error);
          if (scmErrorTarget(code) === 'section') {
            this.sectionError.emit(code);
            return;
          }
          this.notifications
            .open(errorMessage(this.transloco, code), { appearance: 'negative' })
            .subscribe();
        },
      }),
    );
  }

  protected startNew(): void {
    this.editing.set({ kind: 'new' });
  }
}
