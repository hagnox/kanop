// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { connection, connectionAccount } from '../../../core/scm/testing';
import { ConnectionAccount } from '../../../model/scm';
import { ScmAccounts } from './scm-accounts';

describe('ScmAccounts', () => {
  let fixture: ComponentFixture<ScmAccounts>;
  let http: HttpTestingController;
  const confirm = vi.fn(() => of(true));
  const notify = vi.fn((_message: string, _options: unknown) => of(undefined));
  const base = '/api/v1/projects/5/scm/connections/3/accounts';
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function render(editable: boolean, accounts: ConnectionAccount[] | 'fail') {
    await TestBed.configureTestingModule({
      imports: [
        ScmAccounts,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              scm: {
                accounts: {
                  confirmed: 'Confirmed by {{ name }}',
                  confirmedToast: '{{ login }} confirmed for {{ name }}',
                  removed: '{{ login }} removed',
                },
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
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScmAccounts);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('connection', connection());
    fixture.componentRef.setInput('editable', editable);
    await fixture.whenStable();
    const list = http.expectOne(base);
    if (accounts === 'fail') {
      list.flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    } else {
      list.flush(accounts);
    }
    await fixture.whenStable();
  }

  beforeEach(() => {
    confirm.mockClear();
    notify.mockClear();
  });

  afterEach(() => http.verify());

  it('lists the claimed accounts with their state, read only without the rights', async () => {
    await render(false, [
      connectionAccount(),
      connectionAccount({
        id: 10,
        login: 'po-gh',
        confirmed: true,
        confirmedBy: { id: 2, username: 'sm', firstName: 'Sam', lastName: 'Master' },
      }),
    ]);
    expect(el('kn-scm-accounts-3-9-login')!.textContent).toContain('tm-gh');
    expect(el('kn-scm-accounts-3-9-pending')).toBeTruthy();
    expect(el('kn-scm-accounts-3-10-confirmed')!.textContent).toContain(
      'Confirmed by Sam Master (sm)',
    );
    expect(el('kn-scm-accounts-3-9-confirm')).toBeNull();
    expect(el('kn-scm-accounts-3-9-remove')).toBeNull();
  });

  it('shows the empty list and the load failure', async () => {
    await render(true, 'fail');
    expect(el('kn-scm-accounts-3-error')).toBeTruthy();
    fixture.destroy();
    TestBed.resetTestingModule();
    await render(true, []);
    expect(el('kn-scm-accounts-3-empty')).toBeTruthy();
  });

  it('confirms a pending account', async () => {
    await render(true, [connectionAccount()]);
    el('kn-scm-accounts-3-9-confirm')!.click();
    const req = http.expectOne(`${base}/9/confirm`);
    expect(req.request.method).toBe('POST');
    req.flush(
      connectionAccount({
        confirmed: true,
        confirmedBy: { id: 2, username: 'sm', firstName: 'Sam', lastName: 'Master' },
      }),
    );
    await fixture.whenStable();
    expect(el('kn-scm-accounts-3-9-confirmed')).toBeTruthy();
    expect(el('kn-scm-accounts-3-9-confirm')).toBeNull();
    expect(notify.mock.calls[0][0]).toBe('tm-gh confirmed for Tom Member (tm)');
  });

  it('removes an account after confirmation', async () => {
    await render(true, [connectionAccount()]);
    el('kn-scm-accounts-3-9-remove')!.click();
    expect(confirm).toHaveBeenCalledOnce();
    const req = http.expectOne(`${base}/9`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    await fixture.whenStable();
    expect(el('kn-scm-accounts-3-empty')).toBeTruthy();
  });
});
