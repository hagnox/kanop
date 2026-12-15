// SPDX-License-Identifier: AGPL-3.0-only
import { Clipboard } from '@angular/cdk/clipboard';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiHint,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { startWith, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../core/api-error';
import { confirmAction } from '../../core/confirm';
import { validationMessage } from '../../core/form-error';
import { DateTimePipe } from '../../core/i18n/date-time-pipe';
import { InvitationApi } from '../../core/invitation/invitation-api';
import { Invitation, InvitationScope } from '../../model/invitation';
import { userName } from '../../model/user';

/**
 * Invite an e-mail address with a role, list the pending invitations and revoke them. Shown to whoever manages the
 * members of the project or team. Only the hash of a link is stored, so without a mail server the link is shown once,
 * after the invitation, and "New link" invites the same address again to get another one.
 */
@Component({
  imports: [
    DateTimePipe,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiHint,
    TuiInput,
    TuiLabel,
    TuiNotification,
    TuiSelect,
    TuiTable,
  ],
  selector: 'kn-invitations',
  styleUrl: './invitations.scss',
  templateUrl: './invitations.html',
})
export class Invitations {
  private readonly api = inject(InvitationApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly clipboard = inject(Clipboard);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');

  readonly scope = input.required<InvitationScope>();
  readonly targetId = input.required<number>();
  /** Roles offered, the first being the default. */
  readonly roles = input.required<readonly string[]>();
  readonly readonly = input(false);

  protected readonly invitations = signal<Invitation[]>([]);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  /** Link of the last invitation when no mail was sent, with its address. */
  protected readonly link = signal<{ email: string; url: string } | null>(null);
  protected readonly testId = computed(() => `kn-${this.scope()}-invitations`);

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(255)],
    }),
    role: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  private readonly values = toSignal(this.form.events.pipe(startWith(null)));
  protected readonly emailError = computed(() => {
    this.values();
    const control = this.form.controls.email;
    return control.touched ? validationMessage(this.transloco, control.errors) : null;
  });

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly roleLabel = computed(() => {
    this.translation();
    return (role: string): string => (role ? this.transloco.translate(`roles.${role}`) : '');
  });

  constructor() {
    effect(() => {
      const roles = this.roles();
      untracked(() => {
        if (!roles.includes(this.form.controls.role.value)) {
          this.form.controls.role.setValue(roles[0] ?? '');
        }
      });
    });
    effect(() => {
      const scope = this.scope();
      const id = this.targetId();
      untracked(() => this.load(scope, id));
    });
    effect(() => {
      if (this.readonly()) {
        this.form.disable({ emitEvent: false });
      } else {
        this.form.enable({ emitEvent: false });
      }
    });
  }

  protected reload(): void {
    this.load(this.scope(), this.targetId());
  }

  protected invite(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) {
      return;
    }
    const { email, role } = this.form.getRawValue();
    this.send(email.trim(), role, () => this.form.reset({ email: '', role }));
  }

  /** Invites the address again with its role: a new link, mailed when the server sends mail. */
  protected renew(invitation: Invitation): void {
    if (!this.busy()) {
      this.send(invitation.email, invitation.role);
    }
  }

  protected copy(url: string): void {
    if (this.clipboard.copy(url)) {
      this.notify('invitations.copied', {});
    }
  }

  protected revoke(invitation: Invitation): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'invitations.revokeTitle',
      'invitations.revokeConfirm',
      { email: invitation.email },
      'invitations.revoke',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.revoke(this.scope(), this.targetId(), invitation.id)))
      .subscribe({
        next: () => {
          this.invitations.update((all) => all.filter((item) => item.id !== invitation.id));
          if (this.link()?.email === invitation.email) {
            this.link.set(null);
          }
          this.notify('invitations.revoked', { email: invitation.email });
          this.emailInput()?.nativeElement.focus();
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected inviter(invitation: Invitation): string {
    return invitation.invitedBy ? userName(invitation.invitedBy) : '';
  }

  private send(email: string, role: string, done?: () => void): void {
    const known = this.invitations().some((invitation) => invitation.email === email.toLowerCase());
    this.busy.set(true);
    this.link.set(null);
    this.api.invite(this.scope(), this.targetId(), email, role).subscribe({
      next: (sent) => {
        this.busy.set(false);
        const invited = sent.invitation;
        this.link.set(
          sent.mailSent || !sent.link ? null : { email: invited.email, url: sent.link },
        );
        this.invitations.update((all) => [
          invited,
          ...all.filter((invitation) => invitation.id !== invited.id),
        ]);
        done?.();
        this.focusResult(invited.email);
        if (known) {
          this.notify('invitations.renewed', {
            email: invited.email,
            role: this.transloco.translate(`roles.${invited.role}`),
          });
        } else if (sent.mailSent || !sent.link) {
          // A shown link has its own notice saying what to do: a notification on top of it only
          // repeated it, and on a phone it covered the new row.
          this.notify(sent.mailSent ? 'invitations.sent' : 'invitations.created', {
            email: invited.email,
          });
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.fail(error);
      },
    });
  }

  /**
   * Focus moves to what the user needs next, the link to pass on or else the new row, once it is
   * rendered. That is after the notification opened: AlertPlacement checks again on focusin and
   * lifts the stack above the focused element instead of covering it.
   */
  private focusResult(email: string): void {
    afterNextRender(
      () => {
        const id = this.testId();
        const target =
          this.host.nativeElement.querySelector<HTMLElement>(`[data-testid="${id}-link"]`) ??
          this.host.nativeElement.querySelector<HTMLElement>(
            `[data-testid="${id}-row-${CSS.escape(email)}"]`,
          );
        target?.focus();
      },
      { injector: this.injector },
    );
  }

  private notify(key: string, params: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  private load(scope: InvitationScope, id: number): void {
    this.failed.set(false);
    this.api.list(scope, id).subscribe({
      next: (invitations) => this.invitations.set(invitations),
      error: () => this.failed.set(true),
    });
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}
