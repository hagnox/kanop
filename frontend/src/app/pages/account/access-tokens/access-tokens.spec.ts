// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ProgrammaticAccessState } from '../../../model/programmatic-access';
import { AccessToken, CreatedAccessToken } from '../../../model/token';
import { AccessTokens } from './access-tokens';

const future = new Date(Date.now() + 10 * 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();

const token = (patch: Partial<AccessToken> = {}): AccessToken => ({
  id: 1,
  name: 'laptop',
  scopes: ['kanop.mcp'],
  createdAt: '2026-11-01T10:00:00Z',
  expiresAt: future,
  lastUsedAt: null,
  revoked: false,
  level: 'WRITE',
  projects: null,
  ...patch,
});

describe('AccessTokens', () => {
  let fixture: ComponentFixture<AccessTokens>;
  let http: HttpTestingController;
  const open = vi.fn();
  const notify = vi.fn(() => of(null));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => el(testId)?.textContent?.trim();

  const start = async () => {
    fixture = TestBed.createComponent(AccessTokens);
    await fixture.whenStable();
  };
  const flushList = async (
    tokens: AccessToken[],
    access: ProgrammaticAccessState = { personalTokensEnabled: true, mcpEnabled: true },
  ) => {
    http.match('/api/v1/me/tokens/access').forEach((req) => req.flush(access));
    http.expectOne('/api/v1/me/tokens').flush(tokens);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    open.mockReset();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        AccessTokens,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              tokens: {
                revokeTitle: 'Revoke token {{ name }}?',
                revoke: 'Revoke',
                scopeNames: { 'kanop.mcp': 'MCP', 'kanop.api': 'REST API' },
                status: {
                  active: 'Active',
                  expired: 'Expired',
                  revoked: 'Revoked',
                  suspended: 'Suspended',
                },
                scopeOff: '{{ scope }} (off)',
                levels: { READ: { name: 'Read only' }, WRITE: { name: 'Read and write' } },
                limits: {
                  allProjects: 'All projects',
                  noProject: 'No project left',
                  scim: 'Accounts (SCIM)',
                  archived: '{{ key }} (archived)',
                },
              },
              errors: { TOKEN_NOT_FOUND: 'not found', UNKNOWN: 'unknown' },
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
        provideRouter([]),
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows the loading skeleton until the list arrives', async () => {
    await start();
    expect(el('kn-access-tokens-loading')).toBeTruthy();
    await flushList([]);
    expect(el('kn-access-tokens-loading')).toBeNull();
  });

  it('shows the empty state with a single create action in the header', async () => {
    await start();
    await flushList([]);
    expect(el('kn-access-tokens-empty')).toBeTruthy();
    expect(el('kn-access-tokens-empty-create-button')).toBeNull();
    expect(el('kn-access-tokens-create-button')).toBeTruthy();
  });

  it('shows the error state with the backend code and retries', async () => {
    await start();
    http
      .expectOne('/api/v1/me/tokens')
      .flush({ code: 'TOKEN_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(text('kn-access-tokens-error')).toContain('not found');
    el('kn-access-tokens-retry-button')!.click();
    await fixture.whenStable();
    await flushList([token()]);
    expect(el('kn-access-tokens-list')).toBeTruthy();
  });

  it('shows the limits of each token: level, then every project or the keys of its projects', async () => {
    await start();
    await flushList([
      token({ id: 1 }),
      token({
        id: 2,
        level: 'READ',
        projects: [
          { id: 7, pkey: 'DOC', name: 'Docs', archived: true },
          { id: 3, pkey: 'KAN', name: 'Kanop', archived: false },
        ],
      }),
      token({ id: 3, level: 'READ', projects: [] }),
      token({ id: 4, scopes: ['kanop.scim'] }),
    ]);
    const limits = (id: number) =>
      el(`kn-access-tokens-row-${id}`)!.querySelector<HTMLElement>(
        '[data-testid="kn-access-tokens-limits"]',
      )!;
    expect(limits(1).textContent?.trim()).toBe('Read and write · All projects');
    expect(limits(1).title).toBe('');
    expect(limits(2).textContent?.trim()).toBe('Read only · DOC (archived), KAN');
    expect(limits(2).title).toBe('Docs, Kanop');
    expect(limits(2).getAttribute('data-level')).toBe('READ');
    expect(limits(3).textContent?.trim()).toBe('Read only · No project left');
    expect(limits(4).textContent?.trim()).toBe('Accounts (SCIM)');
  });

  it('lists tokens with scopes and the status of each; only active ones can be revoked', async () => {
    await start();
    await flushList([
      token({ id: 1, name: 'live', scopes: ['kanop.mcp', 'kanop.api'] }),
      token({ id: 2, name: 'old', expiresAt: past }),
      token({ id: 3, name: 'gone', revoked: true }),
    ]);
    const status = (id: number) =>
      el(`kn-access-tokens-row-${id}`)!
        .querySelector('[data-testid="kn-access-tokens-status"]')!
        .getAttribute('data-status');
    expect(status(1)).toBe('active');
    expect(status(2)).toBe('expired');
    expect(status(3)).toBe('revoked');
    const scopes = Array.from(
      el('kn-access-tokens-row-1')!.querySelectorAll('[data-testid="kn-access-tokens-scope"]'),
    ).map((scope) => scope.textContent?.trim());
    expect(scopes).toEqual(['MCP', 'REST API']);
    const row = el('kn-access-tokens-row-1')!;
    expect(row.querySelectorAll('dl[data-testid="kn-access-tokens-dates"] dt')).toHaveLength(4);
    expect(row.querySelector('[data-testid="kn-access-tokens-revoke-button-1"]')).toBeTruthy();
    expect(row.getAttribute('data-appearance')).toBe('outline-grayscale');
    expect(el('kn-access-tokens-revoke-button-1')).toBeTruthy();
    expect(el('kn-access-tokens-revoke-button-2')).toBeNull();
    expect(el('kn-access-tokens-revoke-button-3')).toBeNull();
  });

  it('shows the created token once and clears it on dismiss', async () => {
    const created: CreatedAccessToken = { ...token({ id: 9, name: 'new' }), token: 'secret.jwt' };
    open.mockReturnValue(of(created));
    await start();
    await flushList([]);
    el('kn-access-tokens-create-button')!.click();
    await fixture.whenStable();
    http.expectOne('/api/v1/me/tokens').flush([token({ id: 9, name: 'new' })]);
    await fixture.whenStable();

    expect(text('kn-token-reveal-value')).toBe('secret.jwt');
    const config = JSON.parse(text('kn-token-reveal-config')!);
    expect(config.mcpServers.kanop.url).toBe(`${window.location.origin}/mcp`);
    expect(config.mcpServers.kanop.headers.Authorization).toBe('Bearer secret.jwt');
    // The focus stays near the top of the panel, so the warning and the token are not scrolled away.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(el('kn-token-reveal-copy-token-button')),
    );

    el('kn-token-reveal-dismiss-button')!.click();
    await fixture.whenStable();
    expect(el('kn-token-reveal')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('secret.jwt');
    expect(JSON.stringify(localStorage)).not.toContain('secret.jwt');
    expect(JSON.stringify(sessionStorage)).not.toContain('secret.jwt');
  });

  it('revokes after a named confirmation and reloads the list', async () => {
    open.mockReturnValue(of(true));
    await start();
    await flushList([token({ id: 4, name: 'ci' })]);
    el('kn-access-tokens-revoke-button-4')!.click();
    await fixture.whenStable();
    const config = open.mock.calls[0][1] as {
      label: string;
      data: { yes: string; appearance: string };
    };
    expect(config.label).toContain('ci');
    expect(config.data.yes).toBe('Revoke');
    expect(config.data.appearance).toBe('primary-destructive');
    const req = http.expectOne('/api/v1/me/tokens/4');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    await flushList([token({ id: 4, name: 'ci', revoked: true })]);
    expect(el('kn-access-tokens-revoke-button-4')).toBeNull();
  });

  it('does not call the API when the confirmation is declined', async () => {
    open.mockReturnValue(of(false));
    await start();
    await flushList([token({ id: 4 })]);
    el('kn-access-tokens-revoke-button-4')!.click();
    await fixture.whenStable();
    http.expectNone('/api/v1/me/tokens/4');
  });

  it('notifies the translated error when the revocation fails', async () => {
    open.mockReturnValue(of(true));
    await start();
    await flushList([token({ id: 4 })]);
    el('kn-access-tokens-revoke-button-4')!.click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/me/tokens/4')
      .flush({ code: 'TOKEN_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith('not found', { appearance: 'negative' });
    await flushList([]);
  });
  it('says the administrator turned tokens off: no Create, active tokens suspended, revoke kept', async () => {
    await start();
    await flushList(
      [token({ id: 1, scopes: ['kanop.api'] }), token({ id: 2, name: 'old', expiresAt: past })],
      { personalTokensEnabled: false, mcpEnabled: true },
    );
    expect(el('kn-access-tokens-off')).toBeTruthy();
    expect(el('kn-access-tokens-create-button')).toBeNull();
    const row = el('kn-access-tokens-row-1')!;
    expect(
      row.querySelector('[data-testid="kn-access-tokens-status"]')!.getAttribute('data-status'),
    ).toBe('suspended');
    expect(el('kn-access-tokens-revoke-button-1')).toBeTruthy();
    expect(
      el('kn-access-tokens-row-2')!
        .querySelector('[data-testid="kn-access-tokens-status"]')!
        .getAttribute('data-status'),
    ).toBe('expired');
  });

  it('marks the MCP scope while the MCP server is off and keeps Create', async () => {
    await start();
    await flushList([token({ id: 1, scopes: ['kanop.mcp', 'kanop.api'] })], {
      personalTokensEnabled: true,
      mcpEnabled: false,
    });
    expect(el('kn-access-tokens-mcp-off')).toBeTruthy();
    expect(el('kn-access-tokens-create-button')).toBeTruthy();
    const mcp = el('kn-access-tokens-row-1')!.querySelector('[data-scope="kanop.mcp"]')!;
    expect(mcp.hasAttribute('data-off')).toBe(true);
    expect(mcp.textContent?.trim()).toBe('MCP (off)');
  });

  it('shows the tokens as they are when the state cannot be read', async () => {
    await start();
    http
      .expectOne('/api/v1/me/tokens/access')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    await flushList([token({ id: 1 })]);
    expect(el('kn-access-tokens-off')).toBeNull();
    expect(el('kn-access-tokens-create-button')).toBeTruthy();
  });
});
