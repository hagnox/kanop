// SPDX-License-Identifier: AGPL-3.0-only
export const ExitCode = {
  ok: 0,
  tool: 1,
  usage: 2,
  auth: 3,
  network: 4,
} as const;

export type ExitCodeValue = (typeof ExitCode)[keyof typeof ExitCode];

export class CliError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly exitCode: ExitCodeValue,
  ) {
    super(message);
  }

  line(): string {
    return this.message ? `${this.code}: ${this.message}` : this.code;
  }
}

export function usageError(message: string): CliError {
  return new CliError('USAGE', message, ExitCode.usage);
}

export function authError(code: string, message: string): CliError {
  return new CliError(code, message, ExitCode.auth);
}

export function networkError(message: string): CliError {
  return new CliError('NETWORK_ERROR', message, ExitCode.network);
}

/** "STORY_NOT_FOUND" becomes "Story not found": the generic text printed when the server sends only a code. */
function genericText(code: string): string {
  const words = code.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The ids sent with the call (`projectId=1, storyId=99`), to tell which object a bare code is about. */
function idsOf(args: Record<string, unknown>): string {
  const ids = Object.entries(args)
    .filter(([key, value]) => key.endsWith('Id') && (typeof value === 'number' || typeof value === 'string'))
    .map(([key, value]) => `${key}=${String(value)}`);
  return ids.length > 0 ? ` (${ids.join(', ')})` : '';
}

/**
 * Message of a `{code, message, fields}` error body (REST answers, structured tool errors): the field details the
 * message does not already name are added in parentheses, `Validation failed (password: at most 128 characters)`.
 */
export function withFields(message: string, fields: unknown): string {
  if (typeof fields !== 'object' || fields === null) {
    return message;
  }
  const details = Object.entries(fields)
    .map(([field, text]) => `${field}: ${String(text)}`)
    .filter((detail) => !message.includes(detail));
  if (details.length === 0) {
    return message;
  }
  return message ? `${message} (${details.join(', ')})` : details.join(', ');
}

/** Tool results flagged `isError` carry `CODE[: message]` as text; the printed line is always `CODE: message`. */
export function toolError(text: string, args: Record<string, unknown> = {}): CliError {
  const flat = text.replace(/\s+/g, ' ').trim();
  const match = /^([A-Z][A-Z0-9_]*)(?::\s*(.*))?$/.exec(flat);
  if (match?.[1]) {
    const message = match[2] || `${genericText(match[1])}${idsOf(args)}`;
    return new CliError(match[1], message, ExitCode.tool);
  }
  return new CliError('TOOL_ERROR', flat || 'Tool call failed', ExitCode.tool);
}
