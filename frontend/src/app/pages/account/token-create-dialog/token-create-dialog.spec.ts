// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Auth } from '../../../core/auth/auth';
import { TOKEN_NAME_MAX } from '../../../model/token';
import { User } from '../../../model/user';
import { TokenCreateDialog } from './token-create-dialog';

describe('TokenCreateDialog', () => {
  let fixture: ComponentFixture<TokenCreateDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;
  const type = async (testId: string, value: string) => {
    const input = el(testId);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async () => {
    el('kn-token-create-submit-button').click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        TokenCreateDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: {
                TOKEN_LIMIT_REACHED: 'limit',
                PROJECT_NOT_FOUND: 'no project',
                UNKNOWN: 'unknown',
              },
              validation: { required: 'required', maxlength: 'at most {{ max }} characters' },
              tokens: {
                create: {
                  scopeRequired: 'pick one',
                  levelScimHint: 'levelScimHint',
                  projects: {
                    allHint: 'allHint',
                    someHint: 'someHint',
                    scimHint: 'scimHint',
                    tooMany: 'at most {{ max }}',
                  },
                },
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
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { completeWith, $implicit: { complete: vi.fn() } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TokenCreateDialog);
    http
      .expectOne((req) => req.url === '/api/v1/projects' && req.params.get('scope') === 'mine')
      .flush([{ id: 3, pkey: 'KAN', name: 'Kanop' }]);
    http
      .expectOne((req) => req.url === '/api/v1/projects' && req.params.get('scope') === 'public')
      .flush([{ id: 7, pkey: 'DOC', name: 'Docs' }]);
    await fixture.whenStable();
  });

  const component = () =>
    fixture.componentInstance as unknown as {
      form: {
        controls: {
          projectIds: { value: number[]; enabled: boolean; setValue(v: number[]): void };
        };
      };
      projects: () => { id: number }[];
    };

  afterEach(() => http.verify());

  it('defaults to 30 days, the MCP scope only, read and write on every project', () => {
    expect(el('kn-token-create-level-WRITE').checked).toBe(true);
    expect(el('kn-token-create-level-READ').checked).toBe(false);
    expect(el('kn-token-create-projects-hint').textContent).toContain('allHint');
    expect(
      component()
        .projects()
        .map((project) => project.id),
    ).toEqual([7, 3]);
    expect(el('kn-token-create-scope-mcp-checkbox').checked).toBe(true);
    expect(el('kn-token-create-scope-api-checkbox').checked).toBe(false);
    expect(el('kn-token-create-expiry-select').value).toBeTruthy();
  });

  it('requires a name', async () => {
    await type('kn-token-create-name-input', '   ');
    await submit();
    http.expectNone('/api/v1/me/tokens');
    expect(el('kn-token-create-name-error').textContent).toContain('required');
  });

  it('moves the focus to the name after an empty submit', async () => {
    el('kn-token-create-submit-button').focus();
    await submit();
    expect(document.activeElement).toBe(el('kn-token-create-name-input'));
  });

  it('moves the focus to the first scope when only the scopes are missing', async () => {
    // The name is focused on open, a little later: wait for it so that it does not land after the submit.
    await vi.waitFor(() => expect(document.activeElement).toBe(el('kn-token-create-name-input')));
    await type('kn-token-create-name-input', 'laptop');
    el('kn-token-create-scope-mcp-checkbox').click();
    el('kn-token-create-submit-button').focus();
    await submit();
    expect(document.activeElement).toBe(el('kn-token-create-scope-mcp-checkbox'));
  });

  it('shows no name error before the first submit', async () => {
    await type('kn-token-create-name-input', '');
    expect(el('kn-token-create-name-error').textContent?.trim()).toBe('');
    expect(fixture.nativeElement.querySelector('tui-textfield[data-mode~="invalid"]')).toBeNull();
  });

  it('says at once that a name is too long, without cutting it', async () => {
    const long = 'x'.repeat(TOKEN_NAME_MAX + 1);
    await type('kn-token-create-name-input', long);
    expect(el('kn-token-create-name-input').value).toBe(long);
    expect(el('kn-token-create-name-error').textContent).toContain(
      `at most ${TOKEN_NAME_MAX} characters`,
    );
    await submit();
    http.expectNone('/api/v1/me/tokens');
  });

  it('requires at least one scope', async () => {
    await type('kn-token-create-name-input', 'laptop');
    el('kn-token-create-scope-mcp-checkbox').click();
    await fixture.whenStable();
    await submit();
    http.expectNone('/api/v1/me/tokens');
    expect(el('kn-token-create-scope-error').textContent).toContain('pick one');
  });

  it('creates the token with the trimmed name, default expiry and selected scopes', async () => {
    await type('kn-token-create-name-input', '  laptop ');
    el('kn-token-create-scope-api-checkbox').click();
    await fixture.whenStable();
    await submit();
    const req = http.expectOne('/api/v1/me/tokens');
    expect(req.request.body).toEqual({
      name: 'laptop',
      expiresInDays: 30,
      scopes: ['kanop.mcp', 'kanop.api'],
      level: 'WRITE',
      projectIds: [],
    });
    const created = { id: 1, name: 'laptop', token: 'jwt' };
    req.flush(created, { status: 201, statusText: 'Created' });
    expect(completeWith).toHaveBeenCalledWith(created);
  });

  it('does not offer the provisioning scope to a user who is not an administrator', () => {
    expect(el('kn-token-create-scope-scim-checkbox')).toBeNull();
  });

  it('lets an administrator ask for the provisioning scope', async () => {
    const root: User = {
      id: 1,
      username: 'root',
      email: 'root@example.org',
      firstName: 'Root',
      lastName: 'Admin',
      admin: true,
    };
    TestBed.inject(Auth).me.set(root);
    await fixture.whenStable();
    await type('kn-token-create-name-input', 'entra');
    el('kn-token-create-scope-mcp-checkbox').click();
    el('kn-token-create-scope-scim-checkbox').click();
    await fixture.whenStable();
    await submit();
    const req = http.expectOne('/api/v1/me/tokens');
    expect(component().form.controls.projectIds.enabled).toBe(false);
    expect(el('kn-token-create-projects-hint').textContent).toContain('scimHint');
    expect(req.request.body).toEqual({
      name: 'entra',
      expiresInDays: 30,
      scopes: ['kanop.scim'],
      level: 'WRITE',
      projectIds: [],
    });
    req.flush({ id: 2, name: 'entra', token: 'jwt' }, { status: 201, statusText: 'Created' });
  });

  it('keeps the chosen projects and the level while the provisioning scope is ticked', async () => {
    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'root',
      email: 'r@example.org',
      firstName: 'R',
      lastName: 'A',
      admin: true,
    });
    await fixture.whenStable();
    el('kn-token-create-level-READ').click();
    component().form.controls.projectIds.setValue([3]);
    await fixture.whenStable();
    el('kn-token-create-scope-scim-checkbox').click();
    await fixture.whenStable();
    expect(component().form.controls.projectIds.value).toEqual([]);
    expect(el('kn-token-create-level-WRITE').checked).toBe(true);
    expect(el('kn-token-create-level-READ').disabled).toBe(true);
    expect(el('kn-token-create-level-scim-hint').textContent).toContain('levelScimHint');
    el('kn-token-create-scope-scim-checkbox').click();
    await fixture.whenStable();
    expect(el('kn-token-create-level-scim-hint')).toBeNull();
    expect(component().form.controls.projectIds.value).toEqual([3]);
    expect(el('kn-token-create-level-READ').disabled).toBe(false);
    expect(el('kn-token-create-level-READ').checked).toBe(true);
  });

  it('creates a read-only token limited to the chosen projects', async () => {
    await type('kn-token-create-name-input', 'report');
    el('kn-token-create-level-READ').click();
    component().form.controls.projectIds.setValue([3]);
    await fixture.whenStable();
    expect(el('kn-token-create-projects-hint').textContent).toContain('someHint');
    await submit();
    const req = http.expectOne('/api/v1/me/tokens');
    expect(req.request.body).toMatchObject({ level: 'READ', projectIds: [3] });
    req.flush({ id: 3, name: 'report', token: 'jwt' }, { status: 201, statusText: 'Created' });
  });

  it('refuses more projects than the server accepts on one token', async () => {
    await vi.waitFor(() => expect(document.activeElement).toBe(el('kn-token-create-name-input')));
    await type('kn-token-create-name-input', 'report');
    component().form.controls.projectIds.setValue(Array.from({ length: 101 }, (_, i) => i + 1));
    await submit();
    http.expectNone('/api/v1/me/tokens');
    expect(el('kn-token-create-projects-error').textContent).toContain('at most 100');
    expect(document.activeElement).toBe(el('kn-token-create-projects-input'));
  });

  it('shows a project the user cannot use inline', async () => {
    await type('kn-token-create-name-input', 'report');
    component().form.controls.projectIds.setValue([99]);
    await submit();
    http
      .expectOne('/api/v1/me/tokens')
      .flush({ code: 'PROJECT_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el('kn-token-create-server-error').textContent).toContain('no project');
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('shows the limit error inline and keeps the dialog open', async () => {
    await type('kn-token-create-name-input', 'laptop');
    await submit();
    http
      .expectOne('/api/v1/me/tokens')
      .flush({ code: 'TOKEN_LIMIT_REACHED' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-token-create-server-error').textContent).toContain('limit');
    expect(completeWith).not.toHaveBeenCalled();
  });
});
