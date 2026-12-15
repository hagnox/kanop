// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiPagination, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Observable, debounceTime, distinctUntilChanged, map } from 'rxjs';
import { AdminUsersApi } from '../../../core/admin/admin-users-api';
import { PagedList } from '../../../core/admin/paged-list';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { discardGuardOptions } from '../../../core/discard-guard';
import { DateTimePipe } from '../../../core/i18n/date-time-pipe';
import { MIN_SEARCH_LENGTH, SEARCH_DEBOUNCE_MS } from '../../../core/search';
import { AdminUser, USER_STATES, UserState, userName } from '../../../model/user';
import { FilterSelect } from '../filter-select/filter-select';
import { UserFormDialog, UserFormDialogData } from '../user-form-dialog/user-form-dialog';
import {
  UserPasswordDialog,
  UserPasswordDialogData,
} from '../user-password-dialog/user-password-dialog';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

/** States offered by the filter; its "All" entry stands for `ALL`. */
const FILTER_STATES = USER_STATES.filter((state) => state !== 'ALL');

/** Administration > Users: paged list with search and state filter, account actions per row. */
@Component({
  imports: [
    PageHeader,
    DateTimePipe,
    FilterSelect,
    FormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiInput,
    TuiLabel,
    TuiPagination,
    TuiSkeleton,
    TuiTable,
    UserAvatar,
  ],
  selector: 'kn-admin-users',
  styleUrls: ['../admin-page.scss', '../admin-table.scss', './admin-users.scss'],
  templateUrl: './admin-users.html',
})
export class AdminUsers {
  protected readonly crumbs = settingsCrumbs('users');
  protected readonly heading = settingsLabel('users');
  private readonly api = inject(AdminUsersApi);
  private readonly auth = inject(Auth);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  protected readonly states = FILTER_STATES;
  protected readonly state = signal<UserState | null>(null);
  protected readonly search = signal('');
  protected readonly searchTooShort = computed(() => {
    const length = this.search().trim().length;
    return length > 0 && length < MIN_SEARCH_LENGTH;
  });
  private readonly query = toSignal(
    toObservable(this.search).pipe(
      map((text) => text.trim()),
      debounceTime(SEARCH_DEBOUNCE_MS),
      map((text) => (text.length >= MIN_SEARCH_LENGTH ? text : null)),
      distinctUntilChanged(),
    ),
    { initialValue: null },
  );
  protected readonly filtered = computed(() => this.query() !== null || this.state() !== null);

  protected readonly busy = signal<number | null>(null);
  /** User whose row menu is open. */
  protected readonly openMenu = signal<number | null>(null);
  protected readonly placeholders = [1, 2, 3];
  protected readonly columns = ['username', 'name', 'email', 'state', 'lastLogin', 'actions'];
  protected readonly users = new PagedList<AdminUser>((page, size) =>
    this.api.list({ query: this.query(), state: this.state() ?? 'ALL' }, page, size),
  );
  protected readonly displayName = userName;

  constructor() {
    effect(() => {
      this.query();
      this.state();
      untracked(() => this.users.load(0));
    });
  }

  protected setMenu(id: number, open: boolean): void {
    this.openMenu.update((current) => (open ? id : current === id ? null : current));
  }

  /** The backend refuses to disable oneself or an administrator (CANNOT_DISABLE_SELF / _ADMIN). */
  protected canToggle(user: AdminUser): boolean {
    return !user.admin && user.id !== this.auth.me()?.id;
  }

  protected create(): void {
    this.openForm(null).subscribe(() => {
      this.users.load();
      this.notify('admin.users.created', 'positive');
    });
  }

  protected edit(user: AdminUser): void {
    this.openForm(user).subscribe(() => {
      this.users.load();
      this.notify('admin.users.saved', 'positive');
    });
  }

  protected setPassword(user: AdminUser): void {
    this.dialogs
      .open<boolean>(new PolymorpheusComponent(UserPasswordDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('admin.users.password.title', { username: user.username }),
        size: 's',
        data: { user } satisfies UserPasswordDialogData,
      })
      .subscribe(() => {
        this.users.replace((item) => item.id === user.id, { ...user, passwordSet: true });
        this.notify('admin.users.password.saved', 'positive');
      });
  }

  protected toggle(user: AdminUser): void {
    const enabled = !user.enabled;
    this.confirmed(
      user,
      enabled ? 'admin.users.enable' : 'admin.users.disable',
      enabled ? 'primary' : 'primary-destructive',
      () => this.api.setEnabled(user.id, enabled),
    );
  }

  /**
   * Mirrors the backend rules, which stay the authority: only an account that can sign in becomes administrator
   * (ACCOUNT_NOT_ACTIVE), and the last active administrator keeps the right (LAST_ADMINISTRATOR).
   */
  protected canToggleAdmin(user: AdminUser): boolean {
    return user.admin ? !user.lastAdministrator : user.enabled && !user.registrationPending;
  }

  /**
   * The backend refuses to revoke the last active administrator (LAST_ADMINISTRATOR). Revoking one's own right
   * ends one's own session, so the page goes to the sign-in at once.
   */
  protected toggleAdmin(user: AdminUser): void {
    const admin = !user.admin;
    const self = user.id === this.auth.me()?.id;
    const key = admin
      ? 'admin.users.grantAdmin'
      : self
        ? 'admin.users.revokeOwnAdmin'
        : 'admin.users.revokeAdmin';
    this.confirmed(
      user,
      key,
      admin ? 'primary' : 'primary-destructive',
      () => this.api.setAdmin(user.id, admin),
      self ? () => this.signOut() : undefined,
    );
  }

  /** The administrator vouches for the address, which the user never confirmed. */
  protected activate(user: AdminUser): void {
    this.confirmed(user, 'admin.users.activate', 'primary', () => this.api.activate(user.id));
  }

  /** Asks for confirmation, then runs the row action and puts the updated account in its row. */
  private confirmed(
    user: AdminUser,
    key: string,
    appearance: 'primary' | 'primary-destructive',
    action: () => Observable<AdminUser>,
    then?: () => void,
  ): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      `${key}.title`,
      `${key}.body`,
      { username: user.username },
      `${key}.yes`,
      appearance,
    ).subscribe(() => {
      this.busy.set(user.id);
      action().subscribe({
        next: (updated) => {
          this.busy.set(null);
          this.users.replace((item) => item.id === user.id, updated);
          this.notify(`${key}.done`, 'positive', { username: user.username });
          then?.();
        },
        error: (error: unknown) => {
          this.busy.set(null);
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe();
          this.users.load();
        },
      });
    });
  }

  private signOut(): void {
    this.auth.clear();
    void this.router.navigate(['/login']);
  }

  private openForm(user: AdminUser | null): Observable<AdminUser> {
    return this.dialogs.open<AdminUser>(new PolymorpheusComponent(UserFormDialog), {
      ...discardGuardOptions(this.dialogs, this.transloco),
      label: this.transloco.translate(
        user ? 'admin.users.form.editTitle' : 'admin.users.form.createTitle',
        { username: user?.username ?? '' },
      ),
      size: 'm',
      data: { user } satisfies UserFormDialogData,
    });
  }

  private notify(
    key: string,
    appearance: 'positive' | 'negative',
    params?: Record<string, string>,
  ): void {
    this.notifications.open(this.transloco.translate(key, params), { appearance }).subscribe();
  }
}
