// SPDX-License-Identifier: AGPL-3.0-only
import { Component, ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiIcon,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiSkeleton, TuiSwitch } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { ProgrammaticAccessAdminApi } from '../../../core/admin/programmatic-access-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { storedFlag } from '../../../core/layout/stored-preference';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';
import {
  ACCESS_SWITCHES,
  AccessSwitch,
  ProgrammaticAccess,
  accessEnabled,
  accessLockedBy,
  accessUpdate,
  activeTokens,
} from '../../../model/programmatic-access';
import { PageHeader } from '../../../shared/page-header/page-header';

/**
 * Settings > Instance > Access: the personal token and MCP server switches. A switch changes on the
 * server at once; turning one off asks first, since every client using it stops working.
 */
@Component({
  imports: [
    PageHeader,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiIcon,
    TuiNotification,
    TuiSkeleton,
    TuiSwitch,
    TuiTitle,
  ],
  selector: 'kn-admin-access',
  styleUrls: ['../admin-page.scss', './admin-access.scss'],
  templateUrl: './admin-access.html',
})
export class AdminAccess {
  protected readonly crumbs = settingsCrumbs('access');
  protected readonly heading = settingsLabel('access');
  private readonly api = inject(ProgrammaticAccessAdminApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly switches = ACCESS_SWITCHES;
  protected readonly access = signal<ProgrammaticAccess | null>(null);
  protected readonly loading = signal(true);
  protected readonly failureCode = signal<string | null>(null);
  protected readonly saving = signal<AccessSwitch | null>(null);
  protected readonly placeholders = [1, 2];
  /** The switches arrived on an upgraded instance already on: say so once per browser. */
  protected readonly upgradeNoticeClosed = storedFlag('kn-access-upgrade-notice-closed', false);

  protected readonly controls: Record<AccessSwitch, FormControl<boolean>> = {
    personalTokens: new FormControl(false, { nonNullable: true }),
    mcp: new FormControl(false, { nonNullable: true }),
  };

  protected readonly enabled = accessEnabled;
  protected readonly lockedBy = accessLockedBy;
  protected readonly active = activeTokens;

  constructor() {
    this.load();
    for (const which of ACCESS_SWITCHES) {
      this.controls[which].valueChanges
        .pipe(takeUntilDestroyed())
        .subscribe((wanted) => this.toggle(which, wanted));
    }
  }

  protected load(): void {
    this.loading.set(true);
    this.failureCode.set(null);
    this.api.get().subscribe({
      next: (access) => {
        // A first visit with both switches off is a new installation: there was nothing before them.
        if (!access.personalTokensEnabled && !access.mcpEnabled) {
          this.upgradeNoticeClosed.set(true);
        }
        this.show(access);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failureCode.set(apiError(error).code);
      },
    });
  }

  protected closeUpgradeNotice(): void {
    this.upgradeNoticeClosed.set(true);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('input[tuiSwitch]:enabled')?.focus(),
      { injector: this.injector },
    );
  }

  /** MCP tokens are personal tokens: while those are off, the MCP count is of suspended ones. */
  protected stateKey(access: ProgrammaticAccess, which: AccessSwitch): string {
    if (!accessEnabled(access, which)) {
      return '.stateOff';
    }
    return which === 'mcp' && !access.personalTokensEnabled ? '.stateOnTokensOff' : '.stateOn';
  }

  private toggle(which: AccessSwitch, wanted: boolean): void {
    const access = this.access();
    if (!access || accessEnabled(access, which) === wanted) {
      return;
    }
    if (this.saving()) {
      this.controls[which].setValue(!wanted, { emitEvent: false });
      return;
    }
    // The switch shows the server's state; it moves once the server has applied the change.
    this.controls[which].setValue(!wanted, { emitEvent: false });
    if (wanted) {
      this.save(which, true);
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      `admin.access.${which}.confirmTitle`,
      `admin.access.${which}.${which === 'mcp' && !access.personalTokensEnabled ? 'confirmTextTokensOff' : 'confirmText'}`,
      { count: String(activeTokens(access, which)) },
      `admin.access.${which}.confirmYes`,
      'primary-destructive',
    ).subscribe(() => this.save(which, false));
  }

  private save(which: AccessSwitch, enabled: boolean): void {
    const access = this.access();
    if (!access) {
      return;
    }
    this.saving.set(which);
    this.api.update(accessUpdate(access, which, enabled)).subscribe({
      next: (saved) => {
        this.saving.set(null);
        this.show(saved);
        this.notifications
          .open(
            this.transloco.translate(`admin.access.${which}.${enabled ? 'onDone' : 'offDone'}`),
            {
              appearance: 'positive',
            },
          )
          .subscribe();
      },
      error: (error: unknown) => {
        this.saving.set(null);
        this.syncControls();
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  private show(access: ProgrammaticAccess): void {
    this.access.set(access);
    this.syncControls();
  }

  /** Switches follow the server; a locked one cannot move. A saving one stays focusable. */
  private syncControls(): void {
    const access = this.access();
    if (!access) {
      return;
    }
    for (const which of ACCESS_SWITCHES) {
      const control = this.controls[which];
      control.setValue(accessEnabled(access, which), { emitEvent: false });
      if (accessLockedBy(access, which)) {
        control.disable({ emitEvent: false });
      } else {
        control.enable({ emitEvent: false });
      }
    }
  }
}
