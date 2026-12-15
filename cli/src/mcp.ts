// SPDX-License-Identifier: AGPL-3.0-only
import { CliError, ExitCode, authError, networkError } from './errors.js';
import { restError, send } from './http.js';

export interface JsonSchema {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  format?: string;
  items?: JsonSchema;
  properties?: Record<string, JsonSchema>;
  required?: string[];
}

export interface Tool {
  name: string;
  description?: string;
  inputSchema?: JsonSchema;
}

export interface ToolResult {
  content?: { type: string; text?: string }[];
  structuredContent?: unknown;
  isError?: boolean;
}

interface RpcMessage {
  id?: number | string | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export type RestAnswer = { ok: true; data: unknown } | { ok: false; reason: 'scope' | 'unavailable' };

const USAGE_RPC_CODES = new Set([-32601, -32602]);

/** Client of the stateless MCP endpoint: one authenticated POST per JSON-RPC request, no session. */
export class McpClient {
  private nextId = 1;

  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchFn: typeof fetch,
  ) {}

  async listTools(): Promise<Tool[]> {
    const tools: Tool[] = [];
    let cursor: string | undefined;
    do {
      const page = (await this.request('tools/list', cursor ? { cursor } : {})) as {
        tools?: Tool[];
        nextCursor?: string;
      };
      tools.push(...(page.tools ?? []));
      cursor = page.nextCursor;
    } while (cursor);
    return tools;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    return (await this.request('tools/call', { name, arguments: args })) as ToolResult;
  }

  async request(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId++;
    const response = await this.send(`${this.baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    await checkStatus(response);
    const message = parseMessage(await response.text(), response.headers.get('content-type') ?? '', id);
    if (message.error) {
      const exitCode = USAGE_RPC_CODES.has(message.error.code) ? ExitCode.usage : ExitCode.tool;
      throw new CliError('MCP_ERROR', message.error.message, exitCode);
    }
    return message.result;
  }

  /** GET on the REST API with the same token, used by `whoami`; never fails on an HTTP status or a non JSON body. */
  async getJson(path: string): Promise<RestAnswer> {
    const response = await this.send(`${this.baseUrl}${path}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${this.token}` },
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, reason: 'scope' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'unavailable' };
    }
    try {
      return { ok: true, data: (await response.json()) as unknown };
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
  }

  private send(url: string, init: RequestInit): Promise<Response> {
    return send(this.fetchFn, url, init);
  }
}

const MCP_SCOPE_REFUSED = { code: 'FORBIDDEN', message: 'token lacks the kanop.mcp scope' };

/**
 * A refusal with a `{code, message}` body (personal tokens or the MCP server turned off by the administrator) is
 * printed as the server words it; a bare 403 means the token lacks the MCP scope.
 */
async function checkStatus(response: Response): Promise<void> {
  if (response.ok) {
    return;
  }
  if (response.status === 401) {
    throw authError('UNAUTHORIZED', 'token rejected (invalid, expired or revoked); run kanop login');
  }
  throw await restError(response, response.status === 403 ? MCP_SCOPE_REFUSED : undefined);
}

function parseMessage(body: string, contentType: string, id: number): RpcMessage {
  const candidates = contentType.includes('text/event-stream') ? sseData(body) : [body];
  for (const candidate of candidates) {
    let message: RpcMessage;
    try {
      message = JSON.parse(candidate) as RpcMessage;
    } catch {
      continue;
    }
    // Notifications and answers to other requests carry no or another id.
    if (message.id === id) {
      return message;
    }
  }
  throw networkError('unexpected answer from the MCP endpoint');
}

function sseData(body: string): string[] {
  return body
    .split(/\r?\n\r?\n/)
    .map((event) =>
      event
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n'),
    )
    .filter((data) => data.length > 0);
}
