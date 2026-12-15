// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { apiError, errorMessage } from '../../../core/api-error';
import { appAddress } from '../../../core/app-url';
import { confirmAction } from '../../../core/confirm';
import { discardGuardOptions } from '../../../core/discard-guard';
import { restoreFocus } from '../../../core/focus';
import { TokenApi } from '../../../core/tokens/token-api';
import { ProgrammaticAccessState } from '../../../model/programmatic-access';
import { AccessToken, CreatedAccessToken, TokenStatus, tokenStatus } from '../../../model/token';
import { TokenCreateDialog } from '../token-create-dialog/token-create-dialog';
import { TokenReveal } from '../token-reveal/token-reveal';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

/** A token is suspended while it is active but the administrator turned personal tokens off. */
type ShownStatus = TokenStatus | 'suspended';

const STATUS_APPEARANCE: Record<ShownStatus, string> = {
  active: 'positive',
  suspended: 'warning',
  expired: 'warning',
  revoked: 'negative',
};

const STATUS_ICON: Record<ShownStatus, string> = {
  active: '@tui.circle-check',
  suspended: '@tui.circle-pause',
  expired: '@tui.clock',
  revoked: '@tui.ban',
};

@Component({
  imports: [
    PageHeader,
    TokenReveal,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiHint,
    TuiNotification,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-access-tokens',
  styleUrl: './access-tokens.scss',
  templateUrl: './access-tokens.html',
})
export class AccessTokens {
  protected readonly crumbs = settingsCrumbs('tokens');
  protected readonly heading = settingsLabel('tokens');
  private readonly api = inject(TokenApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly mcpUrl = appAddress(inject(DOCUMENT), '/mcp');
  protected readonly tokens = signal<AccessToken[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly created = signal<CreatedAccessToken | null>(null);
  protected readonly placeholders = [1, 2, 3];
  /** Null until known, or when it cannot be read: the page then shows tokens as they are. */
  protected readonly access = signal<ProgrammaticAccessState | null>(null);
  protected readonly tokensOff = computed(() => this.access()?.personalTokensEnabled === false);
  protected readonly mcpOff = computed(() => this.access()?.mcpEnabled === false);

  constructor() {
    this.load();
  }

  protected status(token: AccessToken): ShownStatus {
    const status = tokenStatus(token);
    return status === 'active' && this.tokensOff() ? 'suspended' : status;
  }

  protected appearance(token: AccessToken): string {
    return STATUS_APPEARANCE[this.status(token)];
  }

  protected icon(token: AccessToken): string {
    return STATUS_ICON[this.status(token)];
  }

  /** "Read only · KAN, DOC": the level, then every project or the keys of the only ones the token reaches. */
  protected limits(token: AccessToken): string {
    this.lang();
    if (token.scopes.length === 1 && token.scopes[0] === 'kanop.scim') {
      return this.transloco.translate('tokens.limits.scim');
    }
    const level = this.transloco.translate(`tokens.levels.${token.level ?? 'WRITE'}.name`);
    return `${level} · ${this.projectLimit(token)}`;
  }

  /** Full project names, for the hover text of the limits. */
  protected limitTitle(token: AccessToken): string | null {
    return token.projects?.length ? token.projects.map((project) => project.name).join(', ') : null;
  }

  private projectLimit(token: AccessToken): string {
    const projects = token.projects ?? null;
    if (projects === null) {
      return this.transloco.translate('tokens.limits.allProjects');
    }
    if (projects.length === 0) {
      return this.transloco.translate('tokens.limits.noProject');
    }
    return projects
      .map((project) =>
        project.archived
          ? this.transloco.translate('tokens.limits.archived', { key: project.pkey })
          : project.pkey,
      )
      .join(', ');
  }

  protected formatDate(iso: string): string {
    return new Intl.DateTimeFormat(this.lang(), { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso),
    );
  }

  protected load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.api.access().subscribe({
        next: (access) => this.access.set(access),
        error: () => this.access.set(null),
      });
    }
    this.failed.set(false);
    this.api.list().subscribe({
      next: (tokens) => {
        this.tokens.set(tokens);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (silent) {
          this.notifyError(apiError(error).code);
          return;
        }
        this.tokens.set([]);
        this.failureCode.set(apiError(error).code);
        this.failed.set(true);
      },
    });
  }

  protected openCreate(): void {
    this.dialogs
      .open<CreatedAccessToken>(new PolymorpheusComponent(TokenCreateDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('tokens.create.title'),
        size: 'm',
        appearance: 'taiga kn-dialog-top',
        data: { mcpOff: this.mcpOff() },
      })
      .subscribe((token) => {
        this.created.set(token);
        this.load(true);
        // The dismiss button sits under the token: focusing it scrolled the warning and the token out of view.
        restoreFocus(this.injector, this.host.nativeElement, ['kn-token-reveal-copy-token-button']);
      });
  }

  protected dismiss(): void {
    this.created.set(null);
    restoreFocus(this.injector, this.host.nativeElement, ['kn-access-tokens-create-button']);
  }

  protected revoke(token: AccessToken): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'tokens.revokeTitle',
      'tokens.revokeConfirm',
      { name: token.name },
      'tokens.revoke',
      'primary-destructive',
    ).subscribe(() =>
      this.api.revoke(token.id).subscribe({
        next: () => {
          this.notifications
            .open(this.transloco.translate('tokens.revoked', { name: token.name }), {
              appearance: 'positive',
            })
            .subscribe();
          this.load(true);
        },
        error: (error: unknown) => {
          const { code } = apiError(error);
          this.notifyError(code);
          if (code === 'TOKEN_NOT_FOUND') {
            this.load(true);
          }
        },
      }),
    );
  }

  private notifyError(code: string): void {
    this.notifications
      .open(errorMessage(this.transloco, code), { appearance: 'negative' })
      .subscribe();
  }
}
