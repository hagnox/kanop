// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { LinkedIdentity } from '../../../model/identity';
import { LinkedAccounts } from './linked-accounts';

const identity = (patch: Partial<LinkedIdentity> = {}): LinkedIdentity => ({
  id: 7,
  provider: 'corp',
  issuer: 'https://idp.example',
  subjectHint: 'jd***',
  linkedAt: '2026-11-01T10:00:00Z',
  ...patch,
});

const config = {
  registrationEnabled: true,
  oidcProviders: [{ id: 'corp', name: 'Corp', loginUrl: '/oauth2/authorization/corp' }],
  saml2Providers: [{ id: 'saml', name: 'Saml IdP', loginUrl: '/saml2/authenticate/saml' }],
};

describe('LinkedAccounts', () => {
  let fixture: ComponentFixture<LinkedAccounts>;
  let http: HttpTestingController;
  const open = vi.fn();
  const notify = vi.fn(() => of(null));
  const navigate = vi.fn(() => Promise.resolve(true));
  let query: Record<string, string> = {};

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  const start = async (identities: LinkedIdentity[] | 'fail') => {
    fixture = TestBed.createComponent(LinkedAccounts);
    await fixture.whenStable();
    http.expectOne('/api/v1/auth/config').flush(config);
    const list = http.expectOne('/api/v1/me/identities');
    if (identities === 'fail') {
      list.flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    } else {
      list.flush(identities);
    }
    await fixture.whenStable();
  };

  beforeEach(async () => {
    open.mockReset();
    notify.mockClear();
    navigate.mockClear();
    query = {};
    await TestBed.configureTestingModule({
      imports: [
        LinkedAccounts,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              identities: {
                unlinkTitle: 'Unlink {{ name }}?',
                link: 'Link {{ name }}',
                linkedSuccess: 'Account linked',
              },
              errors: {
                LAST_LOGIN_METHOD: 'last method',
                IDENTITY_ALREADY_LINKED: 'already linked',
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
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get queryParamMap() {
                return convertToParamMap(query);
              },
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(navigate);
  });

  afterEach(() => http.verify());

  it('lists identities and offers only providers not yet linked', async () => {
    await start([identity()]);
    expect(el('kn-linked-accounts-row-7')).toBeTruthy();
    expect(el('kn-linked-accounts-provider')?.textContent).toContain('Corp');
    expect(el('kn-linked-accounts-subject')?.textContent).toContain('jd***');
    expect(el('kn-linked-accounts-link-button-corp')).toBeNull();
    expect(el('kn-linked-accounts-link-button-saml')).toBeTruthy();
  });

  it('shows the empty state', async () => {
    await start([]);
    expect(el('kn-linked-accounts-empty')).toBeTruthy();
    expect(el('kn-linked-accounts-link-button-corp')).toBeTruthy();
  });

  it('shows the error state', async () => {
    await start('fail');
    expect(el('kn-linked-accounts-error')).toBeTruthy();
  });

  it('follows a same-origin link url', async () => {
    await start([]);
    const assign = vi
      .spyOn(
        fixture.componentInstance as unknown as { assignLocation(url: string): void },
        'assignLocation',
      )
      .mockImplementation(() => undefined);
    el('kn-linked-accounts-link-button-corp')!.click();
    http
      .expectOne('/api/v1/me/identities/link/corp')
      .flush({ loginUrl: '/oauth2/authorization/corp?link=1' });
    expect(assign).toHaveBeenCalledWith('./oauth2/authorization/corp?link=1');
  });

  it('refuses a cross-origin link url', async () => {
    await start([]);
    const assign = vi
      .spyOn(
        fixture.componentInstance as unknown as { assignLocation(url: string): void },
        'assignLocation',
      )
      .mockImplementation(() => undefined);
    el('kn-linked-accounts-link-button-corp')!.click();
    http.expectOne('/api/v1/me/identities/link/corp').flush({ loginUrl: 'https://evil.example/x' });
    expect(assign).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalled();
  });

  it('keeps a root path that looks like an address on this origin', async () => {
    await start([]);
    const assign = vi
      .spyOn(
        fixture.componentInstance as unknown as { assignLocation(url: string): void },
        'assignLocation',
      )
      .mockImplementation(() => undefined);
    el('kn-linked-accounts-link-button-corp')!.click();
    http
      .expectOne('/api/v1/me/identities/link/corp')
      .flush({ loginUrl: '/https://evil.example/x' });
    expect(assign).toHaveBeenCalledWith('./https://evil.example/x');
  });

  it('unlinks after a named confirmation', async () => {
    open.mockReturnValue(of(true));
    await start([identity()]);
    el('kn-linked-accounts-unlink-button-7')!.click();
    expect(open.mock.calls[0][1].label).toBe('Unlink Corp?');
    http
      .expectOne('/api/v1/me/identities/7')
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/me/identities').flush([]);
    http.expectOne('/api/v1/auth/config').flush(config);
    expect(notify).toHaveBeenCalled();
  });

  it('translates LAST_LOGIN_METHOD', async () => {
    open.mockReturnValue(of(true));
    await start([identity()]);
    el('kn-linked-accounts-unlink-button-7')!.click();
    http
      .expectOne('/api/v1/me/identities/7')
      .flush({ code: 'LAST_LOGIN_METHOD' }, { status: 409, statusText: 'Conflict' });
    expect((notify.mock.calls[0] as unknown[])[0]).toBe('last method');
    http.expectOne('/api/v1/me/identities').flush([identity()]);
    http.expectOne('/api/v1/auth/config').flush(config);
  });

  it('notifies a successful link and clears the query params', async () => {
    query = { linked: '1' };
    await start([identity()]);
    expect((notify.mock.calls[0] as unknown[])[0]).toBe('Account linked');
    expect((notify.mock.calls[0] as unknown[])[1]).toEqual({ appearance: 'positive' });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { linked: null, error: null } }),
    );
  });

  it('notifies a link failure and clears the query params', async () => {
    query = { error: 'identity_already_linked' };
    await start([]);
    expect((notify.mock.calls[0] as unknown[])[0]).toBe('already linked');
    expect((notify.mock.calls[0] as unknown[])[1]).toEqual({ appearance: 'negative' });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('does nothing without outcome params', async () => {
    await start([]);
    expect(notify).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
