// SPDX-License-Identifier: AGPL-3.0-only
import { toolError, usageError, withFields } from './errors.js';
import type { ToolResult } from './mcp.js';
import { escapeControls, escapeJsonControls } from './terminal.js';

export interface OutputOptions {
  json: boolean;
  quiet: boolean;
  fields?: string[];
  tty: boolean;
}

/** Long free-text properties left out of default columns; `--fields` or `--json` shows them. */
const LONG_TEXT = new Set(['description', 'notes', 'vision', 'retrospective', 'doneDefinition']);
const MAX_DEFAULT_COLUMNS = 8;
const MAX_DEFAULT_CELL = 60;
/** Shown in place of a line break so a multi-line value stays on one table line. */
const LINE_BREAK = '⏎';

type Row = Record<string, unknown>;

const isRecord = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Data of a successful result: structured content, else the text content parsed as JSON, else the text. */
export function resultData(result: ToolResult, args: Record<string, unknown> = {}): unknown {
  const text = (result.content ?? [])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n');
  if (result.isError) {
    throw toolError(structuredErrorLine(result.structuredContent) ?? (text || 'TOOL_ERROR'), args);
  }
  if (result.structuredContent !== undefined) {
    return unwrap(result.structuredContent);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** `CODE[: message]` of a structured tool error (`{code, message, fields}`, as REST error bodies), else null. */
function structuredErrorLine(value: unknown): string | null {
  if (!isRecord(value) || typeof value.code !== 'string') {
    return null;
  }
  const message = withFields(typeof value.message === 'string' ? value.message : '', value.fields);
  return message ? `${value.code}: ${message}` : value.code;
}

/** Structured content must be an object, so servers wrap other values as `{ "result": ... }`. */
function unwrap(value: unknown): unknown {
  if (isRecord(value) && Object.keys(value).length === 1 && 'result' in value) {
    return value['result'];
  }
  return value;
}

function pick(row: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), row);
}

/** Whether the path leads to a value; a null on the way is a legitimately empty cell. */
function resolves(row: unknown, path: string): boolean {
  let value = row;
  for (const key of path.split('.')) {
    if (value === null) {
      return true;
    }
    if (!isRecord(value) || !(key in value)) {
      return false;
    }
    value = value[key];
  }
  return true;
}

/** A field that no row resolves is a typo or a path into a scalar: say so instead of printing blank cells. */
function checkFields(rows: Row[], fields: string[] | undefined): void {
  const unknown = fields?.filter((field) => !rows.some((row) => resolves(row, field)));
  if (unknown?.length) {
    const available = Object.keys(rows[0] ?? {}).join(', ');
    throw usageError(`unknown field ${unknown.join(', ')} in --fields; available: ${available}`);
  }
}

function label(value: unknown): unknown {
  if (isRecord(value)) {
    return value['username'] ?? value['name'] ?? value['pkey'] ?? value['id'] ?? JSON.stringify(value);
  }
  return value;
}

function cell(value: unknown, truncate: boolean): string {
  const shown = label(value);
  let text: string;
  if (shown === null || shown === undefined) {
    text = '';
  } else if (Array.isArray(shown)) {
    text = shown.map((v) => String(label(v))).join(',');
  } else {
    text = String(shown);
  }
  // Escaped before truncating and padding, so widths count what the terminal shows.
  text = escapeControls(text.replace(/[ \t]*\r?\n[ \t]*/g, ` ${LINE_BREAK} `).replace(/\s+/g, ' ').trim());
  return truncate && text.length > MAX_DEFAULT_CELL ? `${text.slice(0, MAX_DEFAULT_CELL - 1)}…` : text;
}

const isObjectArray = (value: unknown) => Array.isArray(value) && value.some(isRecord);

function defaultColumns(rows: Row[]): string[] {
  const keys: string[] = [];
  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      const shown = !LONG_TEXT.has(key) && !key.endsWith('At') && !isObjectArray(value);
      if (shown && !keys.includes(key)) {
        keys.push(key);
      }
    }
  }
  // The readable reference (S7, KAN-12, KAN-T34) is what people type back: right after the id.
  const ref = keys.indexOf('ref');
  if (ref > 1) {
    keys.splice(ref, 1);
    keys.splice(keys[0] === 'id' ? 1 : 0, 0, 'ref');
  }
  return keys.slice(0, MAX_DEFAULT_COLUMNS);
}

function table(header: string[], lines: string[][], tty: boolean): string {
  const all = [header, ...lines];
  if (!tty) {
    return all.map((line) => line.join('\t')).join('\n');
  }
  const widths = header.map((_, i) => Math.max(...all.map((line) => (line[i] ?? '').length)));
  return all.map((line) => line.map((c, i) => c.padEnd(widths[i] ?? 0)).join('  ').trimEnd()).join('\n');
}

function renderRows(rows: unknown[], options: OutputOptions): string {
  if (rows.length === 0) {
    return '';
  }
  if (!rows.every(isRecord)) {
    return rows.map((row) => cell(row, false)).join('\n');
  }
  checkFields(rows, options.fields);
  const columns = options.fields ?? defaultColumns(rows);
  const truncate = options.fields === undefined;
  const lines = rows.map((row) => columns.map((column) => cell(pick(row, column), truncate)));
  return table(columns, lines, options.tty);
}

function renderObject(object: Row, options: OutputOptions): string {
  if (options.fields) {
    checkFields([object], options.fields);
    return options.fields.map((field) => `${field}\t${cell(pick(object, field), false)}`).join('\n');
  }
  const scalars = Object.entries(object).filter(([, value]) => !isObjectArray(value));
  const blocks = [scalars.map(([key, value]) => `${key}\t${cell(value, false)}`).join('\n')];
  for (const [key, value] of Object.entries(object)) {
    if (isObjectArray(value)) {
      blocks.push(`# ${key}\n${renderRows(value as unknown[], options)}`);
    }
  }
  return blocks.filter(Boolean).join('\n\n');
}

function ids(data: unknown): string {
  const rows = Array.isArray(data) ? data : [data];
  return rows
    .map((row) => (isRecord(row) ? row['id'] : undefined))
    .filter((id) => id !== undefined && id !== null)
    .join('\n');
}

export function render(data: unknown, options: OutputOptions): string {
  if (options.json) {
    return escapeJsonControls(JSON.stringify(data, null, options.tty ? 2 : undefined));
  }
  if (options.quiet) {
    return ids(data);
  }
  if (Array.isArray(data)) {
    return renderRows(data, options);
  }
  if (isRecord(data)) {
    return renderObject(data, options);
  }
  return data === null || data === undefined ? '' : String(data);
}
