// SPDX-License-Identifier: AGPL-3.0-only
import { provideRouter } from '@angular/router';
import { HttpRequest } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { AdminTestBed, adminUser, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { Auth } from '../../../core/auth/auth';
import { SEARCH_DEBOUNCE_MS } from '../../../core/search';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { AdminUsers } from './admin-users';

const BASE = '/api/v1/admin/users';
const isList = (r: HttpRequest<unknown>) => r.url === BASE && r.method === 'GET';
const afterDebounce = () => new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_MS + 50));

describe('AdminUsers', () => {
  let fixture: ComponentFixture<AdminUsers>;
  let bed: AdminTestBed;
  type Internals = { state: { set(v: string | null): void } };
  const internals = () => fixture.componentInstance as unknown as Internals;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const row = (username: string) => el(`kn-admin-users-row-${username}`)!;
  // Row menus render in the Taiga portal, outside the component.
  const item = (testId: string) =>
    document.body.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const toggleMenu = async (username: string) => {
    el(`kn-admin-users-menu-button-${username}`)!.click();
    await fixture.whenStable();
    await settlePortals();
  };
  const runFromMenu = async (username: string, testId: string) => {
    await toggleMenu(username);
    item(testId)!.click();
    await fixture.whenStable();
    await settlePortals();
  };

  const type = async (text: string) => {
    const input = el('kn-admin-users-search-input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  const showList = async (items = [adminUser()], total = items.length) => {
    bed.http.expectOne(isList).flush({ items, total });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    bed = await configureAdminTest(AdminUsers, [provideRouter([])]);
    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'root',
      email: 'root@example.org',
      firstName: 'Root',
      lastName: 'Admin',
      admin: true,
    });
    fixture = TestBed.createComponent(AdminUsers);
    mountPortals();
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('shows the skeleton, then the first page of all users', async () => {
    expect(el('kn-admin-users-loading')).toBeTruthy();
    const req = bed.http.expectOne(isList);
    expect(req.request.params.get('state')).toBe('ALL');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.has('query')).toBe(false);
    req.flush({
      items: [
        adminUser(),
        adminUser({
          id: 3,
          username: 'bob',
          enabled: false,
          passwordSet: false,
          lastLoginAt: null,
        }),
      ],
      total: 2,
    });
    await fixture.whenStable();
    expect(byTestId(row('alice'), 'kn-admin-users-name')?.textContent).toContain('Alice Doe');
    expect(byTestId(row('alice'), 'kn-admin-users-email')?.textContent).toContain(
      'alice@example.org',
    );
    expect(byTestId(row('alice'), 'kn-admin-users-state')?.getAttribute('data-enabled')).toBe(
      'true',
    );
    const bob = row('bob');
    expect(byTestId(bob, 'kn-admin-users-state')?.textContent).toContain(
      'admin.users.state.DISABLED',
    );
    expect(byTestId(bob, 'kn-admin-users-no-password')).toBeTruthy();
    expect(byTestId(bob, 'kn-admin-users-last-login')?.textContent).toContain('admin.users.never');
    expect(el('kn-admin-users-pagination')).toBeNull();
  });

  it('keeps each row compact: short date with the full one in a hint, actions as labelled icons', async () => {
    await showList([adminUser({ lastLoginAt: '2026-11-07T12:00:00Z' })]);
    const date = byTestId(row('alice'), 'kn-admin-users-last-login')!.querySelector('time')!;
    expect(date.textContent?.trim()).toBe('11/7/26');
    expect(date.getAttribute('datetime')).toBe('2026-11-07T12:00:00Z');
    expect(el('kn-admin-users-table')?.getAttribute('data-size')).toBe('s');
    const edit = el('kn-admin-users-edit-button-alice')!;
    const more = el('kn-admin-users-menu-button-alice')!;
    expect(edit.getAttribute('aria-label')).toBe('admin.users.actions.edit');
    expect(more.getAttribute('aria-label')).toBe('admin.users.actions.more');
    expect(edit.textContent?.trim()).toBe('');
    expect(el('kn-admin-users-password-button-alice')).toBeNull();
  });

  it('stacks into labelled cards on a narrow window, like the member lists', async () => {
    await showList([adminUser()]);
    expect(el('kn-admin-users-table')?.classList).toContain('kn-stacked-table');
    expect(byTestId(row('alice'), 'kn-admin-users-last-login')!.getAttribute('data-label')).toBe(
      'admin.users.columns.lastLogin',
    );
  });

  it('searches from 2 characters on, after the debounce, from the first page', async () => {
    await showList();
    await type('a');
    expect(el('kn-admin-users-search-hint')?.textContent).toContain('admin.users.searchTooShort');
    await afterDebounce();
    bed.http.expectNone(isList);

    await type(' al ');
    await afterDebounce();
    await fixture.whenStable();
    const req = bed.http.expectOne(isList);
    expect(req.request.params.get('query')).toBe('al');
    expect(req.request.params.get('page')).toBe('0');
    req.flush({ items: [], total: 0 });
    await fixture.whenStable();
    expect(el('kn-admin-users-empty')?.textContent).toContain('admin.users.noMatch');
    expect(el('kn-admin-users-search-hint')?.textContent?.trim()).toBe('');
  });

  it("leaves clearing the search to Taiga's button: no native search input", async () => {
    await showList();
    const input = el('kn-admin-users-search-input') as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input.getAttribute('enterkeyhint')).toBe('search');
  });

  it('filters by state and pages', async () => {
    await showList([adminUser()], 45);
    expect(el('kn-admin-users-pagination')).toBeTruthy();
    internals().state.set('DISABLED');
    await fixture.whenStable();
    const req = bed.http.expectOne(isList);
    expect(req.request.params.get('state')).toBe('DISABLED');
    req.flush({ items: [adminUser()], total: 45 });
    await fixture.whenStable();
    expect(el('kn-admin-users-row-alice')).toBeTruthy();
    internals().state.set('PENDING');
    await fixture.whenStable();
    expect(bed.http.expectOne(isList).request.params.get('state')).toBe('PENDING');
  });

  it('shows the error state with the backend code and retries', async () => {
    bed.http
      .expectOne(isList)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-admin-users-error')?.textContent).toContain('errors.FORBIDDEN');
    el('kn-admin-users-retry-button')!.click();
    await showList([]);
    expect(el('kn-admin-users-empty')?.textContent).toContain('admin.users.none');
  });

  it('opens the create dialog and reloads the list with the new user', async () => {
    await showList();
    bed.confirm.mockReturnValueOnce(of(adminUser({ id: 9, username: 'carol' })));
    el('kn-admin-users-create-button')!.click();
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({ label: 'admin.users.form.createTitle' });
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({ data: { user: null } });
    bed.http
      .expectOne(isList)
      .flush({ items: [adminUser({ id: 9, username: 'carol' })], total: 1 });
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('admin.users.created', { appearance: 'positive' });
  });

  it('opens the edit dialog and reloads the list with the saved user', async () => {
    await showList();
    bed.confirm.mockReturnValueOnce(of(adminUser({ firstName: 'Alicia' })));
    el('kn-admin-users-edit-button-alice')!.click();
    await fixture.whenStable();
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({ data: { user: adminUser() } });
    await showList([adminUser({ firstName: 'Alicia' })]);
    expect(byTestId(row('alice'), 'kn-admin-users-name')?.textContent).toContain('Alicia Doe');
    expect(bed.notify).toHaveBeenCalledWith('admin.users.saved', { appearance: 'positive' });
  });

  it('offers enable / disable to neither oneself nor an administrator', async () => {
    await showList([
      adminUser(),
      adminUser({ id: 1, username: 'root', admin: true }),
      adminUser({ id: 4, username: 'other-admin', admin: true }),
    ]);
    await toggleMenu('alice');
    expect(item('kn-admin-users-disable-button-alice')).toBeTruthy();
    await toggleMenu('alice');
    await toggleMenu('root');
    expect(item('kn-admin-users-disable-button-root')).toBeNull();
    expect(item('kn-admin-users-password-button-root')).toBeTruthy();
    await toggleMenu('root');
    await toggleMenu('other-admin');
    expect(item('kn-admin-users-disable-button-other-admin')).toBeNull();
    expect(byTestId(row('root'), 'kn-admin-users-admin-badge')?.getAttribute('aria-label')).toBe(
      'admin.users.admin',
    );
  });

  it('disables a user after a destructive confirmation naming the user', async () => {
    await showList();
    await runFromMenu('alice', 'kn-admin-users-disable-button-alice');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.users.disable.title',
      data: { yes: 'admin.users.disable.yes', appearance: 'primary-destructive' },
    });
    const req = bed.http.expectOne(`${BASE}/2/enabled`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ enabled: false });
    req.flush(adminUser({ enabled: false }));
    await fixture.whenStable();
    await toggleMenu('alice');
    expect(item('kn-admin-users-enable-button-alice')).toBeTruthy();
    expect(bed.notify).toHaveBeenCalledWith('admin.users.disable.done', {
      appearance: 'positive',
    });
  });

  it('does nothing when the confirmation is cancelled', async () => {
    await showList();
    bed.confirm.mockReturnValueOnce(of(false));
    await runFromMenu('alice', 'kn-admin-users-disable-button-alice');
    bed.http.expectNone(`${BASE}/2/enabled`);
  });

  it('marks a pending account and activates it after a confirmation naming the user', async () => {
    await showList([adminUser({ registrationPending: true })]);
    expect(byTestId(row('alice'), 'kn-admin-users-pending')?.textContent?.trim()).toBe(
      'admin.users.state.PENDING',
    );
    await runFromMenu('alice', 'kn-admin-users-activate-button-alice');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.users.activate.title',
      data: { yes: 'admin.users.activate.yes', appearance: 'primary' },
    });
    const req = bed.http.expectOne(`${BASE}/2/activation`);
    expect(req.request.method).toBe('POST');
    req.flush(adminUser());
    await fixture.whenStable();
    expect(byTestId(row('alice'), 'kn-admin-users-pending')).toBeNull();
    expect(bed.notify).toHaveBeenCalledWith('admin.users.activate.done', {
      appearance: 'positive',
    });
    await toggleMenu('alice');
    expect(item('kn-admin-users-activate-button-alice')).toBeNull();
  });

  it('offers no activation to an account that is not pending', async () => {
    await showList();
    await toggleMenu('alice');
    expect(item('kn-admin-users-password-button-alice')).toBeTruthy();
    expect(item('kn-admin-users-activate-button-alice')).toBeNull();
    expect(byTestId(row('alice'), 'kn-admin-users-pending')).toBeNull();
  });

  it('re-enables a disabled user', async () => {
    await showList([adminUser({ enabled: false })]);
    await runFromMenu('alice', 'kn-admin-users-enable-button-alice');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({ data: { appearance: 'primary' } });
    const req = bed.http.expectOne(`${BASE}/2/enabled`);
    expect(req.request.body).toEqual({ enabled: true });
    req.flush(adminUser());
    await fixture.whenStable();
    await toggleMenu('alice');
    expect(item('kn-admin-users-disable-button-alice')).toBeTruthy();
  });

  it('says "No users." without filters and "no match" with a state filter', async () => {
    await showList([]);
    expect(el('kn-admin-users-empty')?.textContent).toContain('admin.users.none');
    internals().state.set('ENABLED');
    await fixture.whenStable();
    await showList([]);
    expect(el('kn-admin-users-empty')?.textContent).toContain('admin.users.noMatch');
  });

  it('notifies a refused change with its translated text and reloads the list', async () => {
    TestBed.inject(TranslocoService).setTranslation(
      { errors: { CANNOT_DISABLE_ADMIN: 'An administrator account cannot be disabled.' } },
      'en',
      { merge: true },
    );
    await showList();
    await runFromMenu('alice', 'kn-admin-users-disable-button-alice');
    bed.http
      .expectOne(`${BASE}/2/enabled`)
      .flush({ code: 'CANNOT_DISABLE_ADMIN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('An administrator account cannot be disabled.', {
      appearance: 'negative',
    });
    await showList();
  });

  it('grants the administrator right after a confirmation naming the user', async () => {
    await showList();
    await runFromMenu('alice', 'kn-admin-users-grant-admin-button-alice');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.users.grantAdmin.title',
      data: { yes: 'admin.users.grantAdmin.yes', appearance: 'primary' },
    });
    const req = bed.http.expectOne(`${BASE}/2/admin`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ admin: true });
    req.flush(adminUser({ admin: true }));
    await fixture.whenStable();
    expect(byTestId(row('alice'), 'kn-admin-users-admin-badge')).toBeTruthy();
    expect(bed.notify).toHaveBeenCalledWith('admin.users.grantAdmin.done', {
      appearance: 'positive',
    });
    await toggleMenu('alice');
    expect(item('kn-admin-users-revoke-admin-button-alice')).toBeTruthy();
    expect(item('kn-admin-users-grant-admin-button-alice')).toBeNull();
  });

  it("revokes another administrator's right after a destructive confirmation", async () => {
    await showList([adminUser({ id: 4, username: 'other-admin', admin: true })]);
    await runFromMenu('other-admin', 'kn-admin-users-revoke-admin-button-other-admin');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.users.revokeAdmin.title',
      data: { yes: 'admin.users.revokeAdmin.yes', appearance: 'primary-destructive' },
    });
    const req = bed.http.expectOne(`${BASE}/4/admin`);
    expect(req.request.body).toEqual({ admin: false });
    req.flush(adminUser({ id: 4, username: 'other-admin', admin: false }));
    await fixture.whenStable();
    expect(byTestId(row('other-admin'), 'kn-admin-users-admin-badge')).toBeNull();
  });

  it('signs out after revoking its own right', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await showList([adminUser({ id: 1, username: 'root', admin: true })]);
    await runFromMenu('root', 'kn-admin-users-revoke-admin-button-root');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.users.revokeOwnAdmin.title',
      data: { yes: 'admin.users.revokeOwnAdmin.yes', appearance: 'primary-destructive' },
    });
    bed.http.expectOne(`${BASE}/1/admin`).flush(adminUser({ id: 1, username: 'root' }));
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('admin.users.revokeOwnAdmin.done', {
      appearance: 'positive',
    });
    expect(TestBed.inject(Auth).me()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('keeps the last administrator and its session when the backend refuses', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(TranslocoService).setTranslation(
      { errors: { LAST_ADMINISTRATOR: 'The last enabled administrator keeps the right.' } },
      'en',
      { merge: true },
    );
    await showList([adminUser({ id: 1, username: 'root', admin: true })]);
    await runFromMenu('root', 'kn-admin-users-revoke-admin-button-root');
    bed.http
      .expectOne(`${BASE}/1/admin`)
      .flush({ code: 'LAST_ADMINISTRATOR' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('The last enabled administrator keeps the right.', {
      appearance: 'negative',
    });
    expect(TestBed.inject(Auth).me()?.username).toBe('root');
    expect(navigate).not.toHaveBeenCalled();
    await showList([adminUser({ id: 1, username: 'root', admin: true })]);
  });

  it('offers no revoke to the last active administrator', async () => {
    await showList([
      adminUser({ id: 1, username: 'root', admin: true, lastAdministrator: true }),
      adminUser({ id: 4, username: 'other-admin', admin: true }),
    ]);
    await toggleMenu('root');
    expect(item('kn-admin-users-password-button-root')).toBeTruthy();
    expect(item('kn-admin-users-revoke-admin-button-root')).toBeNull();
    await toggleMenu('root');
    await toggleMenu('other-admin');
    expect(item('kn-admin-users-revoke-admin-button-other-admin')).toBeTruthy();
  });

  it('offers the right to no pending or disabled account', async () => {
    await showList([
      adminUser({ registrationPending: true }),
      adminUser({ id: 3, username: 'bob', enabled: false }),
      adminUser({ id: 5, username: 'carol' }),
    ]);
    await toggleMenu('alice');
    expect(item('kn-admin-users-activate-button-alice')).toBeTruthy();
    expect(item('kn-admin-users-grant-admin-button-alice')).toBeNull();
    await toggleMenu('alice');
    await toggleMenu('bob');
    expect(item('kn-admin-users-enable-button-bob')).toBeTruthy();
    expect(item('kn-admin-users-grant-admin-button-bob')).toBeNull();
    await toggleMenu('bob');
    await toggleMenu('carol');
    expect(item('kn-admin-users-grant-admin-button-carol')).toBeTruthy();
  });

  it('opens the password dialog and marks the user as having a password', async () => {
    await showList([adminUser({ passwordSet: false })]);
    expect(byTestId(row('alice'), 'kn-admin-users-no-password')).toBeTruthy();
    await runFromMenu('alice', 'kn-admin-users-password-button-alice');
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.users.password.title',
      data: { user: adminUser({ passwordSet: false }) },
    });
    expect(byTestId(row('alice'), 'kn-admin-users-no-password')).toBeNull();
    expect(bed.notify).toHaveBeenCalledWith('admin.users.password.saved', {
      appearance: 'positive',
    });
  });
});
