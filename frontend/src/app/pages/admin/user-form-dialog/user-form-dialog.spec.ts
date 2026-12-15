// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Observable, of } from 'rxjs';
import { DiscardGuard } from '../../../core/discard-guard';
import { AdminTestBed, adminUser, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { AdminUser } from '../../../model/user';
import { UserFormDialog } from './user-form-dialog';

const BASE = '/api/v1/admin/users';

function discardGuard(confirm: () => Observable<boolean>): DiscardGuard {
  return new DiscardGuard(
    { open: confirm } as unknown as TuiDialogService,
    { translate: (key: string) => key } as unknown as TranslocoService,
  );
}

describe('UserFormDialog', () => {
  let fixture: ComponentFixture<UserFormDialog>;
  let bed: AdminTestBed;
  const completeWith = vi.fn();
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function open(user: AdminUser | null, options: Record<string, unknown> = {}) {
    completeWith.mockClear();
    bed = await configureAdminTest(UserFormDialog, [
      {
        provide: POLYMORPHEUS_CONTEXT,
        useValue: { completeWith, $implicit: { complete: vi.fn() }, data: { user }, ...options },
      },
    ]);
    fixture = TestBed.createComponent(UserFormDialog);
    await fixture.whenStable();
  }

  const fill = async (testId: string, value: string) => {
    const input = el(testId) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  const fillAccount = async () => {
    await fill('kn-user-form-username-input', 'carol');
    await fill('kn-user-form-first-name-input', ' Carol ');
    await fill('kn-user-form-last-name-input', 'King');
    await fill('kn-user-form-email-input', 'carol@example.org');
  };

  const submit = async () => {
    el('kn-user-form-submit-button')!.click();
    await fixture.whenStable();
  };

  afterEach(() => bed.http.verify());

  it('asks before closing once the form is dirty', async () => {
    const confirm = vi.fn(() => of(false));
    const guard = discardGuard(confirm);
    await open(adminUser(), { closable: guard, dismissible: guard });
    const closes: boolean[] = [];
    guard.subscribe((value) => closes.push(value));
    expect(closes).toEqual([true]);
    expect(confirm).not.toHaveBeenCalled();

    await fill('kn-user-form-first-name-input', 'Alicia');
    guard.subscribe((value) => closes.push(value));
    expect(closes).toEqual([true]);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('checks the fields before calling the API', async () => {
    await open(null);
    await fill('kn-user-form-username-input', 'a b');
    await fill('kn-user-form-email-input', 'not-an-email');
    await submit();
    expect(el('kn-user-form-username-error')?.textContent).toContain('validation.pattern');
    expect(el('kn-user-form-email-error')?.textContent).toContain('validation.email');
    bed.http.expectNone(BASE);
  });

  it('creates an account without a password when none is typed', async () => {
    await open(null);
    expect(el('kn-user-form-password-input')).toBeTruthy();
    await fillAccount();
    await submit();
    const req = bed.http.expectOne(BASE);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      username: 'carol',
      firstName: 'Carol',
      lastName: 'King',
      email: 'carol@example.org',
    });
    const created = adminUser({ id: 9, username: 'carol', passwordSet: false });
    req.flush(created);
    expect(completeWith).toHaveBeenCalledWith(created);
  });

  it('sends the optional password and checks its length', async () => {
    await open(null);
    await fillAccount();
    await fill('kn-user-form-password-input', 'short');
    await submit();
    bed.http.expectNone(BASE);
    expect(el('kn-user-form')?.textContent).toContain('validation.minlength');
    await fill('kn-user-form-password-input', 'a-long-enough-password');
    await submit();
    const req = bed.http.expectOne(BASE);
    expect(req.request.body).toMatchObject({ password: 'a-long-enough-password' });
    req.flush(adminUser());
  });

  it('shows a taken username under its field and keeps the dialog open', async () => {
    await open(null);
    await fillAccount();
    await submit();
    bed.http
      .expectOne(BASE)
      .flush({ code: 'USERNAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-user-form-username-error')?.textContent).toContain('errors.USERNAME_TAKEN');
    expect(completeWith).not.toHaveBeenCalled();
    expect(bed.notify).not.toHaveBeenCalled();
  });

  it('notifies an error that belongs to no field', async () => {
    await open(null);
    await fillAccount();
    await submit();
    bed.http.expectOne(BASE).flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith(expect.any(String), {
      appearance: 'negative',
      label: 'admin.users.form.failed',
    });
  });

  it('edits an account, prefilled and without a password field', async () => {
    const user = adminUser();
    await open(user);
    expect((el('kn-user-form-username-input') as HTMLInputElement).value).toBe('alice');
    expect(el('kn-user-form-password-input')).toBeNull();
    await fill('kn-user-form-email-input', 'alice@new.org');
    await submit();
    const req = bed.http.expectOne(`${BASE}/2`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      username: 'alice',
      firstName: 'Alice',
      lastName: 'Doe',
      email: 'alice@new.org',
    });
    req.flush({ code: 'EMAIL_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-user-form-email-error')?.textContent).toContain('errors.EMAIL_TAKEN');
  });
});
