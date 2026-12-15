// SPDX-License-Identifier: AGPL-3.0-only
import { CliError, ExitCode, networkError, withFields, type ExitCodeValue } from './errors.js';

export const TIMEOUT_MS = 30_000;

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/**
 * One HTTP request with the CLI timeout; a transport failure becomes a NETWORK_ERROR naming the host only.
 * Every request carries a token, a password or tool arguments, and a 307/308 would resend them to wherever the
 * server points, so a redirect is reported instead of followed.
 */
export async function send(fetchFn: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetchFn(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw networkError(describeFetchError(error, url));
  }
  if (REDIRECTS.has(response.status)) {
    throw new CliError(
      'REDIRECT_REFUSED',
      `the server answered ${response.status} redirecting to ${redirectTarget(response, url)}; nothing is sent there. Use that address with --url or kanop login`,
      ExitCode.network,
    );
  }
  return response;
}

/** The origin only: the path and query of the Location may carry anything. */
function redirectTarget(response: Response, url: string): string {
  const location = response.headers.get('location');
  try {
    const origin = location ? new URL(location, url).origin : 'null';
    return origin === 'null' ? 'another address' : origin;
  } catch {
    return 'another address';
  }
}

function describeFetchError(error: unknown, url: string): string {
  const host = new URL(url).host;
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `no answer from ${host} after ${TIMEOUT_MS / 1000}s`;
  }
  const cause = error instanceof Error ? (error.cause as { code?: string } | undefined) : undefined;
  return `cannot reach ${host}${cause?.code ? ` (${cause.code})` : ''}`;
}

interface ErrorBody {
  code?: unknown;
  message?: unknown;
  fields?: unknown;
}

async function errorBody(response: Response): Promise<ErrorBody> {
  try {
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null ? (body as ErrorBody) : {};
  } catch {
    return {};
  }
}

function exitCodeOf(status: number): ExitCodeValue {
  if (status === 400) {
    return ExitCode.usage;
  }
  if (status === 401 || status === 403 || status === 423) {
    return ExitCode.auth;
  }
  return ExitCode.tool;
}

/**
 * The REST error body `{code, message, fields}` as one line; `fallback` is used when the server sends no code
 * (a bearer token refused by the resource server answers 401 with an empty body).
 */
export async function restError(response: Response, fallback?: { code: string; message: string }): Promise<CliError> {
  if (response.status >= 500) {
    return networkError(`HTTP ${response.status} from the server`);
  }
  const body = await errorBody(response);
  const exitCode = exitCodeOf(response.status);
  if (typeof body.code !== 'string') {
    return fallback
      ? new CliError(fallback.code, fallback.message, exitCode)
      : new CliError(`HTTP_${response.status}`, 'request refused by the server', exitCode);
  }
  const message = typeof body.message === 'string' ? body.message : '';
  return new CliError(body.code, withFields(message, body.fields), exitCode);
}

const BEARER_REFUSED = {
  code: 'UNAUTHORIZED',
  message: 'token rejected (invalid, expired, revoked or without the kanop.api scope); run kanop login',
};

/** REST calls with the profile's token, for the built-in commands that have no MCP tool. */
export class RestClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchFn: typeof fetch,
  ) {}

  async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await send(this.fetchFn, `${this.baseUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      throw await restError(response, response.status === 401 ? BEARER_REFUSED : undefined);
    }
    if (response.status === 204) {
      return undefined;
    }
    try {
      return (await response.json()) as unknown;
    } catch {
      throw networkError('unexpected answer from the server');
    }
  }
}
