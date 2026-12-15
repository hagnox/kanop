// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { connection } from '../../../core/scm/testing';
import { ScmConnection } from '../../../model/scm';
import { ScmConnectionForm } from './scm-connection-form';

describe('ScmConnectionForm', () => {
  let fixture: ComponentFixture<ScmConnectionForm>;
  let http: HttpTestingController;
  let saved: ScmConnection[];
  let sectionErrors: string[];
  const base = '/api/v1/projects/5/scm/connections';
  const confirm = vi.fn(() => of(true));

  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const type = async (testid: string, value: string) => {
    const input = query<HTMLInputElement>(testid)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async () => {
    query<HTMLFormElement>('kn-scm-connection-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  const fail = async (code: string, status = 409) => {
    http.expectOne(base).flush({ code }, { status, statusText: 'Error' });
    await fixture.whenStable();
  };

  async function render(existing: ScmConnection | null = null) {
    await TestBed.configureTestingModule({
      imports: [
        ScmConnectionForm,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: {
                SCM_CONNECTION_NAME_TAKEN: 'Name taken.',
                SCM_BASE_URL_NOT_ALLOWED: 'Address refused.',
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    saved = [];
    sectionErrors = [];
    fixture = TestBed.createComponent(ScmConnectionForm);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('connection', existing);
    fixture.componentInstance.saved.subscribe((value) => saved.push(value));
    fixture.componentInstance.sectionError.subscribe((code) => sectionErrors.push(code));
    await fixture.whenStable();
  }

  // A queued answer left by a test must not reach the next one.
  beforeEach(() => confirm.mockReset());
  afterEach(() => http.verify());

  it('never autocompletes the secrets and masks them', async () => {
    await render();
    for (const id of ['kn-scm-form-credential-input', 'kn-scm-form-secret-input']) {
      const input = query<HTMLInputElement>(id)!;
      expect(input.autocomplete).toBe('off');
      expect(input.type).toBe('password');
    }
  });

  it('requires a name and a webhook secret of at least 16 characters to create', async () => {
    await render();
    await submit();
    expect(query('kn-scm-form-name-error')!.textContent).toContain('validation.required');
    expect(query('kn-scm-form-secret-error')!.textContent).toContain('validation.required');
    await type('kn-scm-form-name-input', 'GH');
    await type('kn-scm-form-secret-input', 'short');
    await submit();
    expect(query('kn-scm-form-secret-error')!.textContent).toContain('validation.minlength');
    http.expectNone(base);
  });

  it('creates with the public forge as a null base URL and an optional token', async () => {
    await render();
    await type('kn-scm-form-name-input', ' Company ');
    await type('kn-scm-form-secret-input', '0123456789abcdef');
    await submit();
    const request = http.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      type: 'GITHUB',
      name: 'Company',
      baseUrl: null,
      apiCredential: null,
      webhookSecret: '0123456789abcdef',
    });
    request.flush(connection());
    await fixture.whenStable();
    expect(saved).toHaveLength(1);
  });

  it('requires and sends the server address of a Gitea or Forgejo connection', async () => {
    await render();
    fixture.componentInstance['form'].controls.type.setValue('FORGEJO');
    await fixture.whenStable();
    const baseUrl = query<HTMLInputElement>('kn-scm-form-base-url-input')!;
    expect(baseUrl.required).toBe(true);
    expect(baseUrl.placeholder).toBe('scm.form.baseUrlPlaceholderSelfHosted');
    expect(query('kn-scm-form-base-url-hint')!.textContent).toContain(
      'scm.form.baseUrlHintSelfHosted',
    );
    await type('kn-scm-form-name-input', 'Forgejo');
    await type('kn-scm-form-secret-input', '0123456789abcdef');
    await submit();
    expect(query('kn-scm-form-base-url-error')!.textContent).toContain('validation.required');
    http.expectNone(base);
    await type('kn-scm-form-base-url-input', 'https://git.acme.org/');
    await submit();
    const request = http.expectOne(base);
    expect(request.request.body).toEqual(
      expect.objectContaining({ type: 'FORGEJO', baseUrl: 'https://git.acme.org' }),
    );
    request.flush(connection({ type: 'FORGEJO', baseUrl: 'https://git.acme.org' }));
    await fixture.whenStable();
    expect(saved).toHaveLength(1);
  });

  it('drops the address requirement when switching back to a forge with a public instance', async () => {
    await render();
    const form = fixture.componentInstance['form'];
    form.controls.type.setValue('GITEA');
    await fixture.whenStable();
    expect(form.controls.baseUrl.hasError('required')).toBe(true);
    form.controls.type.setValue('GITLAB');
    await fixture.whenStable();
    expect(form.controls.baseUrl.valid).toBe(true);
    expect(query<HTMLInputElement>('kn-scm-form-base-url-input')!.placeholder).toBe(
      'https://gitlab.com',
    );
  });

  it('shows "set" for both stored secrets on edit and keeps them by default', async () => {
    await render(connection({ id: 3, name: 'GH' }));
    expect(query('kn-scm-form-credential-status')!.textContent).toContain('scm.form.credentialSet');
    expect(query('kn-scm-form-secret-status')!.textContent).toContain('scm.form.secretSet');
    expect(query<HTMLInputElement>('kn-scm-form-credential-input')!.value).toBe('');
    expect(query<HTMLInputElement>('kn-scm-form-secret-input')!.value).toBe('');
    await submit();
    const request = http.expectOne(`${base}/3`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'GH',
      baseUrl: null,
      apiCredential: null,
      webhookSecret: null,
    });
    request.flush(connection());
  });

  it('warns and asks before a new address deletes the stored secrets', async () => {
    await render(connection({ id: 3, name: 'GH' }));
    expect(query('kn-scm-form-address-warning')).toBeNull();
    await type('kn-scm-form-base-url-input', 'https://ghe.acme.org');
    expect(query('kn-scm-form-address-warning')!.textContent).toContain(
      'scm.form.addressChangeWarning',
    );
    await submit();
    expect(confirm).toHaveBeenCalledTimes(1);
    const request = http.expectOne(`${base}/3`);
    expect(request.request.body.baseUrl).toBe('https://ghe.acme.org');
    request.flush(
      connection({ id: 3, hasApiCredential: false, hasWebhookSecret: false, secretsCleared: true }),
    );
    await fixture.whenStable();
    expect(saved[0].secretsCleared).toBe(true);
  });

  it('keeps the form when the address change is not confirmed', async () => {
    confirm.mockReturnValueOnce(of(false));
    await render(connection({ id: 3, name: 'GH' }));
    await type('kn-scm-form-base-url-input', 'https://ghe.acme.org');
    await submit();
    expect(confirm).toHaveBeenCalledTimes(1);
    http.expectNone(`${base}/3`);
    expect(saved).toHaveLength(0);
  });

  it('saves a rename, or a new address with both secrets typed again, without asking', async () => {
    await render(connection({ id: 3, name: 'GH' }));
    await type('kn-scm-form-name-input', 'GitHub');
    await submit();
    http.expectOne(`${base}/3`).flush(connection({ id: 3 }));
    await fixture.whenStable();
    await type('kn-scm-form-base-url-input', 'https://ghe.acme.org');
    await type('kn-scm-form-credential-input', 'new-token');
    await type('kn-scm-form-secret-input', 'fedcba9876543210');
    expect(query('kn-scm-form-address-warning')).toBeNull();
    await submit();
    http.expectOne(`${base}/3`).flush(connection({ id: 3 }));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks to enter the secrets again after a new address deleted them', async () => {
    await render(
      connection({ id: 3, hasApiCredential: false, hasWebhookSecret: false, secretsCleared: true }),
    );
    expect(query('kn-scm-form-reenter')!.textContent).toContain('scm.form.reenterSecrets');
    expect(query('kn-scm-form-credential-status')!.textContent).toContain(
      'scm.form.credentialNotSet',
    );
  });

  it('shows "not set" for missing secrets', async () => {
    await render(connection({ hasApiCredential: false, hasWebhookSecret: false }));
    expect(query('kn-scm-form-credential-status')!.textContent).toContain(
      'scm.form.credentialNotSet',
    );
    expect(query('kn-scm-form-secret-status')!.textContent).toContain('scm.form.secretNotSet');
    expect(query('kn-scm-form-credential-remove')).toBeNull();
  });

  it('removes the token only through the explicit switch', async () => {
    await render(connection({ id: 3 }));
    query<HTMLInputElement>('kn-scm-form-credential-remove')!.click();
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-scm-form-credential-input')!.readOnly).toBe(true);
    await submit();
    const request = http.expectOne(`${base}/3`);
    expect(request.request.body.apiCredential).toBe('');
    expect(request.request.body.webhookSecret).toBeNull();
    request.flush(connection());
  });

  it('replaces a secret when a new value is typed', async () => {
    await render(connection({ id: 3 }));
    await type('kn-scm-form-credential-input', 'new-token');
    await type('kn-scm-form-secret-input', 'fedcba9876543210');
    await submit();
    const request = http.expectOne(`${base}/3`);
    expect(request.request.body.apiCredential).toBe('new-token');
    expect(request.request.body.webhookSecret).toBe('fedcba9876543210');
    request.flush(connection());
  });

  it('shows the public forge as an empty base URL with it as placeholder', async () => {
    await render(connection());
    const input = query<HTMLInputElement>('kn-scm-form-base-url-input')!;
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('https://github.com');
  });

  it('puts a name conflict on the name field', async () => {
    await render();
    await type('kn-scm-form-name-input', 'GH');
    await type('kn-scm-form-secret-input', '0123456789abcdef');
    await submit();
    await fail('SCM_CONNECTION_NAME_TAKEN');
    expect(query('kn-scm-form-name-error')!.textContent).toContain('Name taken.');
    await type('kn-scm-form-name-input', 'GH2');
    expect(query('kn-scm-form-name-error')!.textContent).not.toContain('Name taken.');
  });

  it('puts a refused address on the base URL field', async () => {
    await render();
    await type('kn-scm-form-name-input', 'GL');
    await type('kn-scm-form-base-url-input', 'https://evil.example');
    await type('kn-scm-form-secret-input', '0123456789abcdef');
    await submit();
    await fail('SCM_BASE_URL_NOT_ALLOWED', 400);
    expect(query('kn-scm-form-base-url-error')!.textContent).toContain('Address refused.');
  });

  it('reports a missing encryption key to the section', async () => {
    await render();
    await type('kn-scm-form-name-input', 'GH');
    await type('kn-scm-form-secret-input', '0123456789abcdef');
    await submit();
    await fail('SCM_ENCRYPTION_KEY_MISSING', 503);
    expect(sectionErrors).toEqual(['SCM_ENCRYPTION_KEY_MISSING']);
  });

  it('shows the forge type through the Taiga select, by its name', async () => {
    await render();
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-scm-form-type-select')!.value).toBe('scm.type.GITHUB');
  });

  it('keeps the forge type fixed on edit', async () => {
    await render(connection({ type: 'GITLAB', baseUrl: 'https://git.acme.org' }));
    expect(query<HTMLInputElement>('kn-scm-form-type-select')!.readOnly).toBe(true);
    expect(query<HTMLInputElement>('kn-scm-form-base-url-input')!.value).toBe(
      'https://git.acme.org',
    );
  });

  it('asks before discarding typed values on cancel', async () => {
    await render();
    let cancelled = 0;
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await type('kn-scm-form-name-input', 'GH');
    query('kn-scm-form-cancel-button')!.click();
    expect(confirm).toHaveBeenCalled();
    expect(cancelled).toBe(1);
  });
});
