// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { CreatedAccessToken } from '../../../model/token';
import { TokenReveal } from './token-reveal';

const created: CreatedAccessToken = {
  id: 1,
  name: 'laptop',
  scopes: ['kanop.mcp'],
  createdAt: '2026-11-01T10:00:00Z',
  expiresAt: '2026-12-01T10:00:00Z',
  lastUsedAt: null,
  revoked: false,
  level: 'WRITE',
  projects: null,
  token: 'secret.jwt',
};

describe('TokenReveal', () => {
  let fixture: ComponentFixture<TokenReveal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TokenReveal,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(TokenReveal);
    fixture.componentRef.setInput('token', created);
    fixture.componentRef.setInput('mcpUrl', 'https://kanop.test/mcp');
    await fixture.whenStable();
  });

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  it('shows the warning, the token and a configuration snippet with copy buttons', () => {
    expect(el('kn-token-reveal-warning')).toBeTruthy();
    expect(el('kn-token-reveal-value')!.textContent).toBe('secret.jwt');
    expect(el('kn-token-reveal-copy-token-button')).toBeTruthy();
    expect(el('kn-token-reveal-copy-config-button')).toBeTruthy();
    const config = JSON.parse(el('kn-token-reveal-config')!.textContent!);
    expect(config.mcpServers.kanop.url).toBe('https://kanop.test/mcp');
    expect(config.mcpServers.kanop.headers.Authorization).toBe('Bearer secret.jwt');
  });

  it('emits dismissed', () => {
    let dismissed = 0;
    fixture.componentInstance.dismissed.subscribe(() => dismissed++);
    el('kn-token-reveal-dismiss-button')!.click();
    expect(dismissed).toBe(1);
  });

  it('leaves out the MCP client setup while the MCP server is off', async () => {
    fixture.componentRef.setInput('mcpShown', false);
    await fixture.whenStable();
    expect(el('kn-token-reveal-value')).toBeTruthy();
    expect(el('kn-token-reveal-config')).toBeNull();
  });
});
