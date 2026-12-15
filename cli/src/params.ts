// SPDX-License-Identifier: AGPL-3.0-only
import { realpathSync } from 'node:fs';
import { dirname, isAbsolute, normalize, relative, resolve } from 'node:path';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import { usageError } from './errors.js';
import type { JsonSchema, Tool } from './mcp.js';
import { FileTooLargeError } from './runtime.js';

/** `reference`: an id the server also takes as a readable reference (`KAN-12`, `S7`, `current`...). */
export type ParamType = 'string' | 'integer' | 'reference' | 'number' | 'boolean' | 'array' | 'object';

export interface ParamSpec {
  name: string;
  /** Accepted flag names without `--`; the first one is the documented form. */
  flags: string[];
  type: ParamType;
  required: boolean;
  /** Required boolean: a flag has no natural "missing" state, so an absent flag is sent as false. */
  implicitFalse?: boolean;
  description?: string;
  format?: string;
  enum?: string[];
  item?: { type: ParamType; enum?: string[] };
}

export interface GlobalOptions {
  json: boolean;
  quiet: boolean;
  refresh: boolean;
  help: boolean;
  fields?: string[];
  url?: string;
  save?: string;
}

export const GLOBAL_OPTIONS: ParseArgsOptionsConfig = {
  json: { type: 'boolean' },
  quiet: { type: 'boolean', short: 'q' },
  refresh: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  fields: { type: 'string' },
  url: { type: 'string' },
  save: { type: 'string' },
};

export interface ValueSources {
  readFile: (path: string, maxBytes: number) => Promise<string>;
  readBytes: (path: string, maxBytes: number) => Promise<Buffer>;
  /**
   * Set from KANOP_ALLOW_FILE_READ=1 only: a flag would sit in the same argv as text an agent copies from an
   * untrusted source, so that text could unlock the reads itself.
   */
  allowFileRead?: boolean;
  readStdin: () => Promise<string>;
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

function schemaType(schema: JsonSchema | undefined): ParamType {
  if (Array.isArray(schema?.type) && schema.type.includes('integer') && schema.type.includes('string')) {
    return 'reference';
  }
  const declared = Array.isArray(schema?.type) ? schema?.type.find((t) => t !== 'null') : schema?.type;
  switch (declared) {
    case 'integer':
    case 'number':
    case 'boolean':
    case 'array':
    case 'object':
      return declared;
    default:
      return 'string';
  }
}

function enumOf(schema: JsonSchema | undefined): string[] | undefined {
  return schema?.enum?.filter((v) => v !== null).map(String);
}

/**
 * Flag names for each property: the kebab form (`--project-id`), the schema name (`--projectId`) and,
 * for `xxxId` properties, the short form `--xxx` unless another property or a global flag already uses it.
 */
export function paramSpecs(tool: Tool): ParamSpec[] {
  const properties = tool.inputSchema?.properties ?? {};
  const required = new Set(tool.inputSchema?.required ?? []);
  const names = Object.keys(properties);
  const taken = new Set([...Object.keys(GLOBAL_OPTIONS), ...names, ...names.map(kebab)]);
  return names.map((name) => {
    const schema = properties[name];
    const type = schemaType(schema);
    const flags = [...new Set([kebab(name), name])];
    const short = /^(.+)Id$/.exec(name)?.[1];
    if (short && !taken.has(kebab(short))) {
      flags.unshift(kebab(short));
      taken.add(kebab(short));
    }
    const values = enumOf(schema);
    const itemValues = enumOf(schema?.items);
    return {
      name,
      flags,
      type,
      required: required.has(name) && type !== 'boolean',
      ...(required.has(name) && type === 'boolean' ? { implicitFalse: true } : {}),
      ...(schema?.description ? { description: schema.description } : {}),
      ...(schema?.format ? { format: schema.format } : {}),
      ...(values?.length ? { enum: values } : {}),
      ...(type === 'array'
        ? { item: { type: schemaType(schema?.items), ...(itemValues?.length ? { enum: itemValues } : {}) } }
        : {}),
    };
  });
}

export function parseGlobals(values: Record<string, unknown>): GlobalOptions {
  const fields = typeof values['fields'] === 'string' ? values['fields'] : undefined;
  return {
    json: values['json'] === true,
    quiet: values['quiet'] === true,
    refresh: values['refresh'] === true,
    help: values['help'] === true,
    ...(fields ? { fields: fields.split(',').map((f) => f.trim()).filter(Boolean) } : {}),
    ...(typeof values['url'] === 'string' ? { url: values['url'] } : {}),
    ...(typeof values['save'] === 'string' ? { save: values['save'] } : {}),
  };
}

/** Parses argv with the given extra options, rewriting node:util errors into one-line usage errors. */
export function parseFlags(argv: string[], options: ParseArgsOptionsConfig, context: string, allowPositionals = false) {
  try {
    return parseArgs({
      args: argv,
      options: { ...GLOBAL_OPTIONS, ...options },
      strict: true,
      allowPositionals,
      allowNegative: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const flag = /'(-[^']*)'/.exec(message)?.[1];
    const code = (error as { code?: string }).code;
    if (code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') {
      throw usageError(`unknown flag ${flag} for ${context}`);
    }
    if (code === 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL') {
      throw usageError(`unexpected argument ${flag ?? ''} for ${context}`.replace(/ +/g, ' '));
    }
    if (code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') {
      throw usageError(`${flag ?? 'a flag'} needs a value (use --flag=-x for values starting with -)`);
    }
    throw usageError(message.split('.')[0] ?? message);
  }
}

function canonicalEnum(value: string, allowed: string[], flag: string): string {
  const match = allowed.find((a) => a.toLowerCase() === value.toLowerCase());
  if (match === undefined) {
    throw usageError(`--${flag} must be one of ${allowed.join(', ')}`);
  }
  return match;
}

interface ReadState {
  stdinUsed: boolean;
  allowFileRead: boolean;
}

const MAX_FILE_MB = 1;
/** Binary files go as base64: the largest the server takes is a 32 MiB project export (import_project). */
const MAX_BINARY_FILE_MB = 32;
const BASE64_PREFIX = 'base64:';

/** Directories that hold credentials throughout: git metadata, SSH, AWS, GnuPG and Kubernetes. */
const SECRET_DIR = /^\.(git|ssh|aws|gnupg|kube)$/i;

/**
 * `.env*`, npm, netrc and git credentials, SSH private keys (`id_*` without extension), keys, certificates,
 * keystores and KeePass databases.
 */
const SECRET_FILE = /^(\.env.*|\.npmrc|[._]netrc|\.git-credentials|id_[^.]+|.*\.(pem|key|p12|pfx|jks|kdbx))$/i;

/** Relative path inside the current directory: the only `@file` form allowed without KANOP_ALLOW_FILE_READ=1. */
export function isLocalPath(path: string): boolean {
  const normalized = normalize(path);
  return !isAbsolute(normalized) && !/^[A-Za-z]:/.test(normalized) && !normalized.split(/[\\/]/).includes('..');
}

/** Canonical path (links, junctions, Windows short names and letter case resolved); undefined when missing. */
function realPath(path: string): string | undefined {
  try {
    return realpathSync.native(path);
  } catch {
    return undefined;
  }
}

/** Real path check: a symlink or junction below the current directory must not lead outside it. */
export function staysInside(path: string, cwd: string): boolean {
  const real = realPath(resolve(cwd, path));
  if (real === undefined) {
    // A missing file cannot be read anyway; the read reports it.
    return true;
  }
  const root = realpathSync.native(cwd);
  return real !== root && isWithin(real, root);
}

/** Windows opens `name.`, `name ` and `name:stream` as `name`, so a name is also checked without them. */
function spellings(name: string): string[] {
  return [name, name.replace(/:.*$/, '').replace(/[. ]+$/, '')];
}

function looksSecret(path: string): boolean {
  const names = path.split(/[\\/]/).filter(Boolean).map(spellings);
  const matches = (spelled: string[] | undefined, pattern: RegExp) => (spelled ?? []).some((name) => pattern.test(name));
  const base = names.at(-1);
  return names.some((spelled) => matches(spelled, SECRET_DIR))
    || matches(base, SECRET_FILE)
    || (matches(names.at(-2), /^\.docker$/i) && matches(base, /^config\.json$/i));
}

/** Why `@path` is not read, or undefined when it may be. The name it really leads to counts as well. */
export function fileReadRefusal(path: string, cwd: string, allowOutside: boolean): string | undefined {
  const real = realPath(resolve(cwd, path));
  if (looksSecret(path) || (real !== undefined && looksSecret(real))) {
    return 'looks like a secret file (.env*, .git/, .ssh/, credential stores, keys and certificates); it is never read';
  }
  if (!allowOutside && !(isLocalPath(path) && staysInside(path, cwd))) {
    return 'is outside the current directory; reading it needs KANOP_ALLOW_FILE_READ=1 in the environment';
  }
  return undefined;
}

/**
 * `--save` writes only inside the current directory and never over an existing file, whatever the environment:
 * the path may come from text an agent copied, and a write there could replace a script or a config.
 */
export function fileWriteRefusal(path: string, cwd: string): string | undefined {
  const secret = 'looks like a secret file (.env*, .git/, .ssh/, credential stores, keys and certificates); it is never written';
  const outside = 'is outside the current directory; files are saved inside it only';
  if (looksSecret(path)) {
    return secret;
  }
  if (!isLocalPath(path)) {
    return outside;
  }
  if (path.includes(':')) {
    // On Windows `name:stream` writes a hidden alternate data stream of `name`, an existing file included.
    return 'contains ":"; files are saved under a plain name';
  }
  // The file does not exist yet, so the folder it lands in is what a link could redirect.
  const folder = realPath(dirname(resolve(cwd, path)));
  if (folder === undefined) {
    return 'is in a folder that does not exist';
  }
  if (looksSecret(folder)) {
    return secret;
  }
  return isWithin(folder, realpathSync.native(cwd)) ? undefined : outside;
}

function isWithin(real: string, root: string): boolean {
  const inside = relative(root, real);
  return !isAbsolute(inside) && !inside.split(/[\\/]/).includes('..');
}

async function readSource(value: string, flag: string, sources: ValueSources, stdin: ReadState) {
  if (value === '-') {
    if (stdin.stdinUsed) {
      throw usageError('only one flag can read stdin');
    }
    stdin.stdinUsed = true;
    return stripFinalNewline(await sources.readStdin());
  }
  if (value.startsWith('@@')) {
    return value.slice(1);
  }
  if (value.startsWith('@') && value.length > 1) {
    const binary = value.startsWith(BASE64_PREFIX, 1);
    const path = value.slice(binary ? 1 + BASE64_PREFIX.length : 1);
    // Text from an untrusted source must not be able to send arbitrary local files to the server.
    const refusal = fileReadRefusal(path, process.cwd(), stdin.allowFileRead);
    if (refusal) {
      throw usageError(`--${flag}: ${path} ${refusal}`);
    }
    const maxMb = binary ? MAX_BINARY_FILE_MB : MAX_FILE_MB;
    try {
      return binary
        ? (await sources.readBytes(path, maxMb * 1024 * 1024)).toString('base64')
        : stripFinalNewline(await sources.readFile(path, maxMb * 1024 * 1024));
    } catch (error) {
      throw usageError(error instanceof FileTooLargeError ? `--${flag}: ${path} is larger than ${maxMb} MB` : `--${flag}: cannot read file ${path}`);
    }
  }
  return value;
}

function stripFinalNewline(text: string): string {
  return text.replace(/\r?\n$/, '');
}

function convertScalar(raw: string, type: ParamType, flag: string, allowed?: string[], format?: string): unknown {
  switch (type) {
    case 'integer':
      if (!/^-?\d+$/.test(raw)) {
        throw usageError(`--${flag} expects an integer, got ${raw}`);
      }
      return Number(raw);
    case 'reference':
      // A number is an id; anything else goes to the server as is, which resolves it or names it in its error.
      if (/^\d+$/.test(raw)) {
        return Number(raw);
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(raw)) {
        throw usageError(`--${flag} expects an id or a reference such as KAN-12, got ${raw}`);
      }
      return raw;
    case 'number': {
      const value = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(value)) {
        throw usageError(`--${flag} expects a number, got ${raw}`);
      }
      return value;
    }
    case 'boolean':
      if (!/^(true|false)$/i.test(raw)) {
        throw usageError(`--${flag} expects true or false, got ${raw}`);
      }
      return raw.toLowerCase() === 'true';
    default:
      if (allowed) {
        return canonicalEnum(raw, allowed, flag);
      }
      if (format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        throw usageError(`--${flag} expects a date yyyy-MM-dd, got ${raw}`);
      }
      return raw;
  }
}

export const PROJECT_PARAM = 'projectId';
/** The documentation space of the page tools, given instead of the project (`--space ARCH`). */
export const SPACE_PARAM = 'spaceId';
const PROJECT_KEY = /^(?=.*[A-Z])[A-Z0-9]{1,10}$/;

/** A project id flag also takes a project key; the key is returned uppercase and resolved by the caller. */
export function projectRef(raw: string, flag: string, what = 'project'): number | string {
  if (/^\d+$/.test(raw)) {
    return Number(raw);
  }
  const key = raw.toUpperCase();
  if (!PROJECT_KEY.test(key)) {
    throw usageError(`--${flag} expects a ${what} id or key, got ${raw}`);
  }
  return key;
}

function isId(spec: ParamSpec): boolean {
  return spec.type === 'integer' || spec.type === 'reference';
}

async function convert(spec: ParamSpec, raw: unknown, sources: ValueSources, stdin: ReadState) {
  const flag = spec.flags[0] ?? spec.name;
  if (spec.name === PROJECT_PARAM && isId(spec)) {
    return projectRef(String(raw), flag);
  }
  if (spec.name === SPACE_PARAM && isId(spec)) {
    return projectRef(String(raw), flag, 'space');
  }
  if (spec.type === 'boolean') {
    return raw === true;
  }
  if (spec.type === 'array') {
    const item = spec.item ?? { type: 'string' as const };
    if (item.type === 'object') {
      return objectItems(raw as string[], flag, sources, stdin);
    }
    const parts = (raw as string[]).flatMap((value) => value.split(',')).map((v) => v.trim()).filter(Boolean);
    return parts.map((part) => convertScalar(part, item.type, flag, item.enum));
  }
  const text = spec.type === 'string' || spec.type === 'object'
    ? await readSource(raw as string, flag, sources, stdin)
    : (raw as string);
  if (spec.type === 'object') {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw usageError(`--${flag} expects JSON`);
    }
  }
  return convertScalar(text, spec.type, flag, spec.enum, spec.format);
}

/** Object items cannot be split on commas: each flag value is a JSON object or array of objects (inline, @file or -). */
async function objectItems(values: string[], flag: string, sources: ValueSources, stdin: ReadState): Promise<unknown[]> {
  const items: unknown[] = [];
  for (const value of values) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readSource(value, flag, sources, stdin));
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw usageError(`--${flag} expects a JSON object or array of objects`);
      }
      throw error;
    }
    for (const entry of Array.isArray(parsed) ? parsed : [parsed]) {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
        throw usageError(`--${flag} expects a JSON object or array of objects`);
      }
      items.push(entry);
    }
  }
  return items;
}

/** `--x true|false` and `--x=true|false` become `--x` / `--no-x`, which parseArgs understands. */
function normalizeBooleans(argv: string[], booleanFlags: Set<string>): string[] {
  const result: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    const inline = /^--([^=]+)=(true|false)$/i.exec(arg);
    if (inline?.[1] && booleanFlags.has(inline[1])) {
      result.push(inline[2]?.toLowerCase() === 'true' ? `--${inline[1]}` : `--no-${inline[1]}`);
      continue;
    }
    const next = argv[i + 1];
    if (arg.startsWith('--') && booleanFlags.has(arg.slice(2)) && next !== undefined && /^(true|false)$/i.test(next)) {
      result.push(next.toLowerCase() === 'true' ? arg : `--no-${arg.slice(2)}`);
      i++;
      continue;
    }
    result.push(arg);
  }
  return result;
}

/**
 * The one parameter a positional argument stands for: the required id of the entity (`story get 1` is
 * `--story 1`), i.e. the only required integer `xxxId` that is not the project and not already given as a flag.
 */
function positionalTarget(specs: ParamSpec[], given: (spec: ParamSpec) => boolean, context: string): ParamSpec {
  const candidates = specs.filter(
    (spec) => spec.required && isId(spec) && spec.name !== PROJECT_PARAM && spec.name.endsWith('Id'),
  );
  if (candidates.length === 0) {
    throw usageError(`${context} takes no positional argument`);
  }
  const unset = candidates.filter((spec) => !given(spec));
  const [only, ...others] = unset;
  if (!only) {
    throw usageError(`${context}: --${candidates[0]?.flags[0]} and the positional argument are the same parameter`);
  }
  if (others.length > 0) {
    const flags = unset.map((spec) => `--${spec.flags[0]}`).join(', ');
    throw usageError(`${context}: ambiguous positional argument, use ${flags}`);
  }
  return only;
}

/** Builds and validates the tool arguments from argv; returns them with the global options. */
export async function parseToolArgs(
  tool: Tool,
  argv: string[],
  context: string,
  sources: ValueSources,
  project?: string,
  positionals: string[] = [],
): Promise<{ args: Record<string, unknown>; globals: GlobalOptions }> {
  const specs = paramSpecs(tool);
  const options: ParseArgsOptionsConfig = {};
  for (const spec of specs) {
    for (const flag of spec.flags) {
      options[flag] = spec.type === 'boolean'
        ? { type: 'boolean' }
        : { type: 'string', ...(spec.type === 'array' ? { multiple: true } : {}) };
    }
  }
  const booleanFlags = new Set(specs.filter((s) => s.type === 'boolean').flatMap((s) => s.flags));
  const parsed = parseFlags(normalizeBooleans(argv, booleanFlags), options, context, true);
  const { values } = parsed;
  const globals = parseGlobals(values);
  const args: Record<string, unknown> = {};
  if (globals.help) {
    return { args, globals };
  }
  const stdin: ReadState = { stdinUsed: false, allowFileRead: sources.allowFileRead === true };
  const missing: string[] = [];
  const extra = [...positionals, ...parsed.positionals];
  const isGiven = (spec: ParamSpec) => spec.flags.some((flag) => values[flag] !== undefined);
  if (extra.length > 1) {
    throw usageError(`unexpected argument ${extra[1]} for ${context}`);
  }
  const positional = extra[0] === undefined ? undefined : positionalTarget(specs, isGiven, context);
  // A page of a documentation space has no project: the default project would make the call name both.
  const spaceGiven = specs.some((spec) => spec.name === SPACE_PARAM && isGiven(spec));
  for (const spec of specs) {
    if (spec === positional && extra[0] !== undefined) {
      args[spec.name] = convertScalar(extra[0], spec.type, spec.flags[0] ?? spec.name);
      continue;
    }
    const given = spec.flags.filter((flag) => values[flag] !== undefined);
    if (given.length > 1) {
      throw usageError(`--${given[0]} and --${given[1]} are the same parameter`);
    }
    const flag = given[0];
    if (flag === undefined && spec.name === PROJECT_PARAM && project && !spaceGiven) {
      args[spec.name] = await convert(spec, project, sources, stdin);
      continue;
    }
    if (flag === undefined) {
      if (spec.implicitFalse) {
        args[spec.name] = false;
      } else if (spec.required) {
        missing.push(`--${spec.flags[0]}`);
      }
      continue;
    }
    args[spec.name] = await convert(spec, values[flag], sources, stdin);
  }
  if (missing.length > 0) {
    throw usageError(`${context} is missing ${missing.join(', ')}`);
  }
  return { args, globals };
}
