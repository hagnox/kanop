// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { myForgeAccount } from '../../../core/scm/testing';
import { MyForgeAccount } from '../../../model/scm';
import { ForgeAccounts } from './forge-accounts';

describe('ForgeAccounts', () => {
  let fixture: ComponentFixture<ForgeAccounts>;
  let http: HttpTestingController;
  const confirm = vi.fn(() => of(true));
  const notify = vi.fn((_message: string, _options: unknown) => of(undefined));

  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  const start = async (entries: MyForgeAccount[] | 'fail') => {
    fixture = TestBed.createComponent(ForgeAccounts);
    await fixture.whenStable();
    const list = http.expectOne('/api/v1/me/forge-accounts');
    if (entries === 'fail') {
      list.flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    } else {
      list.flush(entries);
    }
    await fixture.whenStable();
  };

  const type = async (value: string) => {
    const input = el<HTMLInputElement>('kn-forge-account-3-login-input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  const submit = async () => {
    el('kn-forge-account-3-link-button')!.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    confirm.mockClear();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        ForgeAccounts,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              forgeAccounts: {
                linked: '{{ login }} linked, {{ project }} confirms it',
                relinked: '{{ login }} linked',
                unlinked: '{{ login }} unlinked',
                loginRequired: 'Enter your login',
                loginInvalid: 'Bad login',
              },
              errors: {
                SCM_FORGE_ACCOUNT_NOT_FOUND: 'No such account',
                UNKNOWN: 'unknown',
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the connections of the caller projects with the state of each account', async () => {
    await start([
      myForgeAccount({ account: { id: 1, login: 'tm-gh', confirmed: true, confirmedAt: 'x' } }),
      myForgeAccount({
        connectionId: 4,
        connectionName: 'GitLab',
        forge: 'GITLAB',
        account: { id: 2, login: 'tm', confirmed: false, confirmedAt: null },
      }),
      myForgeAccount({ connectionId: 5, connectionName: 'Other' }),
    ]);
    expect(el('kn-forge-account-3-connection')!.textContent).toContain('Company GitHub');
    expect(el('kn-forge-account-3-project')!.textContent).toContain('Kanop · KAN');
    expect(el('kn-forge-account-3-login')!.textContent).toContain('tm-gh');
    expect(el('kn-forge-account-3-confirmed')).toBeTruthy();
    expect(el('kn-forge-account-4-pending')!.textContent).toContain('forgeAccounts.pending');
    expect(el('kn-forge-account-5-login-input')).toBeTruthy();
    expect(el('kn-forge-account-5-cancel-button')).toBeNull();
  });

  it('shows the empty state and the load failure with a retry', async () => {
    await start([]);
    expect(el('kn-forge-accounts-empty')).toBeTruthy();
    fixture.destroy();
    await start('fail');
    expect(el('kn-forge-accounts-error')!.textContent).toContain('unknown');
    el('kn-forge-accounts-retry-button')!.click();
    http.expectOne('/api/v1/me/forge-accounts').flush([]);
    await fixture.whenStable();
    expect(el('kn-forge-accounts-empty')).toBeTruthy();
  });

  it('links a login and shows it waiting for confirmation', async () => {
    await start([myForgeAccount()]);
    await type('  tm-gh ');
    await submit();
    const req = http.expectOne('/api/v1/me/forge-accounts/3');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ login: 'tm-gh' });
    req.flush(
      myForgeAccount({ account: { id: 1, login: 'tm-gh', confirmed: false, confirmedAt: null } }),
    );
    await fixture.whenStable();
    expect(el('kn-forge-account-3-pending')).toBeTruthy();
    expect(el('kn-forge-account-3-login-input')).toBeNull();
    expect(notify.mock.calls[0][0]).toBe('tm-gh linked, Kanop confirms it');
  });

  it('checks the login before calling the server', async () => {
    await start([myForgeAccount()]);
    await submit();
    expect(el('kn-forge-account-3-login-error')!.textContent).toContain('Enter your login');
    await type('tm/../admin');
    await submit();
    expect(el('kn-forge-account-3-login-error')!.textContent).toContain('Bad login');
    http.expectNone('/api/v1/me/forge-accounts/3');
  });

  it('shows the refusal of the forge under the field', async () => {
    await start([myForgeAccount()]);
    await type('ghost');
    await submit();
    http
      .expectOne('/api/v1/me/forge-accounts/3')
      .flush({ code: 'SCM_FORGE_ACCOUNT_NOT_FOUND' }, { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(el('kn-forge-account-3-login-error')!.textContent).toContain('No such account');
  });

  it('changes a linked login, or cancels the change', async () => {
    const linked = myForgeAccount({
      account: { id: 1, login: 'tm-gh', confirmed: true, confirmedAt: 'x' },
    });
    await start([linked]);
    el('kn-forge-account-3-change-button')!.click();
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-forge-account-3-login-input')!.value).toBe('tm-gh');
    el('kn-forge-account-3-cancel-button')!.click();
    await fixture.whenStable();
    expect(el('kn-forge-account-3-login')!.textContent).toContain('tm-gh');
    el('kn-forge-account-3-change-button')!.click();
    await fixture.whenStable();
    await type('tm-alt');
    await submit();
    http.expectOne('/api/v1/me/forge-accounts/3').flush(
      myForgeAccount({
        account: { id: 1, login: 'tm-alt', confirmed: false, confirmedAt: null },
      }),
    );
    await fixture.whenStable();
    expect(el('kn-forge-account-3-login')!.textContent).toContain('tm-alt');
    expect(el('kn-forge-account-3-pending')).toBeTruthy();
  });

  it('unlinks an account after confirmation', async () => {
    await start([
      myForgeAccount({ account: { id: 1, login: 'tm-gh', confirmed: true, confirmedAt: 'x' } }),
    ]);
    el('kn-forge-account-3-unlink-button')!.click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledOnce();
    const req = http.expectOne('/api/v1/me/forge-accounts/3');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    await fixture.whenStable();
    expect(el('kn-forge-account-3-login-input')).toBeTruthy();
    expect(notify.mock.calls[0][0]).toBe('tm-gh unlinked');
  });
});
