// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Observable, of } from 'rxjs';
import { DiscardGuard } from '../../../core/discard-guard';
import { AdminTestBed, adminUser, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { UserPasswordDialog } from './user-password-dialog';

const URL = '/api/v1/admin/users/2/password';

function discardGuard(confirm: () => Observable<boolean>): DiscardGuard {
  return new DiscardGuard(
    { open: confirm } as unknown as TuiDialogService,
    { translate: (key: string) => key } as unknown as TranslocoService,
  );
}

describe('UserPasswordDialog', () => {
  let fixture: ComponentFixture<UserPasswordDialog>;
  let bed: AdminTestBed;
  const completeWith = vi.fn();
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  const fill = async (testId: string, value: string) => {
    const input = el(testId) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  const submit = async () => {
    el('kn-user-password-submit-button')!.click();
    await fixture.whenStable();
  };

  const confirm = vi.fn(() => of(false));
  const guard = discardGuard(confirm);

  beforeEach(async () => {
    completeWith.mockClear();
    confirm.mockClear();
    bed = await configureAdminTest(UserPasswordDialog, [
      {
        provide: POLYMORPHEUS_CONTEXT,
        useValue: {
          completeWith,
          $implicit: { complete: vi.fn() },
          data: { user: adminUser() },
          closable: guard,
          dismissible: guard,
        },
      },
    ]);
    fixture = TestBed.createComponent(UserPasswordDialog);
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('asks before closing once a password is typed', async () => {
    const closes: boolean[] = [];
    guard.subscribe((value) => closes.push(value));
    expect(closes).toEqual([true]);
    await fill('kn-user-password-input', 'draft');
    guard.subscribe((value) => closes.push(value));
    expect(closes).toEqual([true]);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('requires a long enough password and a matching confirmation', async () => {
    await submit();
    expect(el('kn-user-password-error')?.textContent).toContain('validation.required');
    await fill('kn-user-password-input', 'short');
    await submit();
    expect(el('kn-user-password-error')?.textContent).toContain('validation.minlength');
    await fill('kn-user-password-input', 'a-long-enough-password');
    await fill('kn-user-password-confirm-input', 'another-long-password');
    await submit();
    expect(el('kn-user-password-confirm-error')?.textContent).toContain('reset.mismatch');
    bed.http.expectNone(URL);
  });

  it('sets the password and closes', async () => {
    await fill('kn-user-password-input', 'a-long-enough-password');
    await fill('kn-user-password-confirm-input', 'a-long-enough-password');
    await submit();
    const req = bed.http.expectOne(URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ password: 'a-long-enough-password' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(completeWith).toHaveBeenCalledWith(true);
  });

  it('notifies a failure and stays open', async () => {
    await fill('kn-user-password-input', 'a-long-enough-password');
    await fill('kn-user-password-confirm-input', 'a-long-enough-password');
    await submit();
    bed.http.expectOne(URL).flush({ code: 'USER_NOT_FOUND' }, { status: 404, statusText: 'Nf' });
    await fixture.whenStable();
    expect(completeWith).not.toHaveBeenCalled();
    expect(bed.notify).toHaveBeenCalledWith(expect.any(String), {
      appearance: 'negative',
      label: 'admin.users.password.failed',
    });
  });
});
