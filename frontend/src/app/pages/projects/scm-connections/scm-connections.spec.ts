// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { connection } from '../../../core/scm/testing';
import { ScmConnection } from '../../../model/scm';
import { ScmConnections } from './scm-connections';

describe('ScmConnections', () => {
  let fixture: ComponentFixture<ScmConnections>;
  let http: HttpTestingController;
  let changes: number;
  const confirm = vi.fn(() => of(true));
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(editable: boolean, connections: ScmConnection[] = [connection()]) {
    await TestBed.configureTestingModule({
      imports: [
        ScmConnections,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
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
    changes = 0;
    fixture = TestBed.createComponent(ScmConnections);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('connections', connections);
    fixture.componentRef.setInput('editable', editable);
    fixture.componentInstance.changed.subscribe(() => changes++);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('lists connections with set / not set badges and never a secret', async () => {
    await render(true, [
      connection({ id: 3, hasApiCredential: true, hasWebhookSecret: true }),
      connection({ id: 4, name: 'GL', type: 'GITLAB', hasApiCredential: false }),
    ]);
    expect(query('kn-scm-connection-3-name')!.textContent).toContain('Company GitHub');
    expect(query('kn-scm-connection-3-credential')!.textContent).toContain(
      'scm.connections.tokenSet',
    );
    expect(query('kn-scm-connection-4-credential')!.textContent).toContain(
      'scm.connections.tokenNotSet',
    );
    expect(query('kn-scm-connection-3-secret')!.textContent).toContain('scm.connections.secretSet');
    expect(query('kn-scm-connections-list')!.querySelectorAll('input')).toHaveLength(0);
  });

  it('shows the empty state', async () => {
    await render(true, []);
    expect(query('kn-scm-connections-empty')!.textContent).toContain(
      'scm.connections.emptyEditable',
    );
  });

  it('is read only without edit rights', async () => {
    await render(false);
    expect(query('kn-scm-new')).toBeNull();
    expect(query('kn-scm-connection-3-edit')).toBeNull();
    expect(query('kn-scm-connection-3-delete')).toBeNull();
    expect(query('kn-scm-connection-3-setup')).toBeTruthy();
  });

  it('unfolds the webhook setup of a connection', async () => {
    await render(false);
    query('kn-scm-connection-3-setup')!.click();
    await fixture.whenStable();
    expect(query('kn-scm-connection-3-webhook-url')).toBeTruthy();
    query('kn-scm-connection-3-setup')!.click();
    await fixture.whenStable();
    expect(query('kn-scm-connection-3-webhook-url')).toBeNull();
  });

  it('unfolds the member accounts of a connection, with the edit rights of the section', async () => {
    await render(true);
    const toggle = query('kn-scm-connection-3-accounts')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    http
      .expectOne('/api/v1/projects/5/scm/connections/3/accounts')
      .flush([
        {
          id: 9,
          user: { id: 4, username: 'tm', firstName: 'Tom', lastName: 'Member' },
          login: 'tm-gh',
          confirmed: false,
          confirmedAt: null,
          confirmedBy: null,
        },
      ]);
    await fixture.whenStable();
    expect(query('kn-scm-accounts-3-9-confirm')).toBeTruthy();
    toggle.click();
    await fixture.whenStable();
    expect(query('kn-scm-accounts-3-list')).toBeNull();
  });

  it('opens the form to create and to edit', async () => {
    await render(true);
    query('kn-scm-new')!.click();
    await fixture.whenStable();
    expect(query('kn-scm-connection-form')).toBeTruthy();
    expect(query('kn-scm-new')).toBeNull();
  });

  it('keeps the form open to enter the secrets again when a new address deleted them', async () => {
    await render(true);
    query<HTMLButtonElement>('kn-scm-connection-3-edit')!.click();
    await fixture.whenStable();
    const form = query<HTMLInputElement>('kn-scm-form-base-url-input')!;
    form.value = 'https://ghe.acme.org';
    form.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    query<HTMLFormElement>('kn-scm-connection-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/scm/connections/3')
      .flush(
        connection({ hasApiCredential: false, hasWebhookSecret: false, secretsCleared: true }),
      );
    await fixture.whenStable();
    expect(changes).toBe(1);
    expect(query('kn-scm-connection-form')).toBeTruthy();
    expect(query('kn-scm-form-reenter')).toBeTruthy();
  });

  it('closes the form after a save that kept the secrets', async () => {
    await render(true);
    query<HTMLButtonElement>('kn-scm-connection-3-edit')!.click();
    await fixture.whenStable();
    query<HTMLFormElement>('kn-scm-connection-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/scm/connections/3').flush(connection());
    await fixture.whenStable();
    expect(changes).toBe(1);
    expect(query('kn-scm-connection-form')).toBeNull();
  });

  it('deletes after confirmation and asks the owner to reload', async () => {
    await render(true);
    query('kn-scm-connection-3-delete')!.click();
    expect(confirm).toHaveBeenCalled();
    const request = http.expectOne('/api/v1/projects/5/scm/connections/3');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    expect(changes).toBe(1);
  });
});
