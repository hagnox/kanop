// SPDX-License-Identifier: AGPL-3.0-only
import { CliError, ExitCode, networkError } from './errors.js';
import { restError, send } from './http.js';

const XSRF_COOKIE = '__Host-XSRF-TOKEN';
const XSRF_HEADER = 'X-XSRF-TOKEN';

export const TOKEN_SCOPES = ['kanop.mcp', 'kanop.api'];

export interface CreatedToken {
  id: number;
  name: string;
  expiresAt?: string;
  token: string;
}

export interface TokenRequest {
  name: string;
  expiresInDays?: number;
}

/** Accounts with no password (SSO only, or created without one) are refused like a wrong password. */
const LOGIN_HINTS: Record<string, string> = {
  BAD_CREDENTIALS: 'wrong username or password, or the account has no password (SSO only or never set)',
  ACCOUNT_DISABLED: 'the account is disabled; an administrator can enable it',
};

/** The server did not check the password: too many failures from this address or for this account. */
function throttledHint(retryAfter: string | null): string {
  const wait = retryAfter && /^\d+$/.test(retryAfter) ? `in ${retryAfter} s` : 'later';
  return `too many failed sign-ins; try again ${wait}. Tokens already issued keep working`;
}

/**
 * A short browser-like session: the SPA form login with its CSRF cookie and header, used only to mint a
 * personal access token, since token endpoints refuse bearer calls. Cookies live in memory only.
 */
export class BrowserSession {
  private readonly cookies = new Map<string, string>();

  private constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch,
  ) {}

  static async signIn(baseUrl: string, fetchFn: typeof fetch, username: string, password: string): Promise<BrowserSession> {
    const session = new BrowserSession(baseUrl, fetchFn);
    const config = await session.request('GET', '/api/v1/auth/config');
    if (!config.ok) {
      throw await restError(config);
    }
    const response = await session.request('POST', '/api/v1/auth/login', {
      contentType: 'application/x-www-form-urlencoded',
      body: new URLSearchParams({ username, password }).toString(),
    });
    if (!response.ok) {
      const error = await restError(response);
      const hint = error.code === 'RATE_LIMITED'
        ? throttledHint(response.headers.get('Retry-After'))
        : LOGIN_HINTS[error.code];
      throw hint ? new CliError(error.code, hint, ExitCode.auth) : error;
    }
    return session;
  }

  async createToken(request: TokenRequest): Promise<CreatedToken> {
    const response = await this.request('POST', '/api/v1/me/tokens', {
      contentType: 'application/json',
      body: JSON.stringify({ ...request, scopes: TOKEN_SCOPES }),
    });
    if (!response.ok) {
      throw await restError(response);
    }
    const body = await jsonOrUndefined(response);
    if (isCreatedToken(body)) {
      return body;
    }
    const revoked = await this.revokeUnreadable(request.name, body);
    throw networkError(revoked
      ? 'unexpected answer when creating the token; it was revoked'
      : `unexpected answer when creating the token; revoke the token "${request.name}" in Settings > My account > Access tokens`);
  }

  async revokeToken(id: number): Promise<void> {
    const response = await this.request('DELETE', `/api/v1/me/tokens/${id}`);
    if (!response.ok) {
      throw await restError(response);
    }
  }

  /**
   * The token may exist although its answer cannot be read: revoke it by the id when the answer has one,
   * else the newest active token with the name just sent.
   */
  private async revokeUnreadable(name: string, body: unknown): Promise<boolean> {
    try {
      const id = (body as { id?: unknown } | undefined)?.id;
      if (typeof id === 'number') {
        await this.revokeToken(id);
        return true;
      }
      const list = await jsonOrUndefined(await this.request('GET', '/api/v1/me/tokens'));
      const candidates = Array.isArray(list)
        ? (list as Array<{ id?: unknown; name?: unknown; revoked?: unknown }>)
          .filter((t) => t.name === name && t.revoked !== true && typeof t.id === 'number')
          .map((t) => t.id as number)
        : [];
      if (candidates.length === 0) {
        return false;
      }
      await this.revokeToken(Math.max(...candidates));
      return true;
    } catch {
      return false;
    }
  }

  /** Best effort: the session also ends on its own when it times out. */
  async signOut(): Promise<void> {
    try {
      await this.request('POST', '/api/v1/auth/logout');
    } catch {
      return;
    }
  }

  private async request(method: string, path: string, payload?: { contentType: string; body: string }): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const xsrf = this.cookies.get(XSRF_COOKIE);
    if (method !== 'GET' && xsrf !== undefined) {
      headers[XSRF_HEADER] = xsrf;
    }
    if (this.cookies.size > 0) {
      headers['Cookie'] = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    }
    if (payload) {
      headers['Content-Type'] = payload.contentType;
    }
    const response = await send(this.fetchFn, `${this.baseUrl}${path}`, {
      method,
      headers,
      ...(payload ? { body: payload.body } : {}),
    });
    this.store(response.headers.getSetCookie());
    return response;
  }

  /** The login rotates both the session and the CSRF token, so every answer may replace them. */
  private store(setCookies: string[]): void {
    for (const header of setCookies) {
      const [pair = '', ...attributes] = header.split(';');
      const separator = pair.indexOf('=');
      if (separator <= 0) {
        continue;
      }
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((attribute) => isExpiry(attribute.trim()));
      if (expired || value === '') {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }
}

/** `Max-Age` of zero or less, or an `Expires` date already past, deletes the cookie. */
function isExpiry(attribute: string): boolean {
  const separator = attribute.indexOf('=');
  if (separator < 0) {
    return false;
  }
  const key = attribute.slice(0, separator).trim().toLowerCase();
  const value = attribute.slice(separator + 1).trim();
  if (key === 'max-age') {
    return Number(value) <= 0;
  }
  if (key === 'expires') {
    const time = Date.parse(value);
    return !Number.isNaN(time) && time <= Date.now();
  }
  return false;
}

async function jsonOrUndefined(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

function isCreatedToken(body: unknown): body is CreatedToken {
  const value = body as Partial<Record<keyof CreatedToken, unknown>> | undefined;
  return typeof value?.id === 'number' && typeof value.token === 'string' && value.token.length > 0
    && typeof value.name === 'string' && (value.expiresAt == null || typeof value.expiresAt === 'string');
}
