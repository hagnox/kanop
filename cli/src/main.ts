// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs';
import { clearProjectKeys, loadCatalogue, storeCatalogue } from './catalogue.js';
import { buildCommands as deriveCommands, resolveCommand, type Command } from './commands.js';
import {
  DEFAULT_PROFILE,
  activeProfile,
  checkProfileName,
  checkTransport,
  configFile,
  defaultProject,
  deleteConfig,
  isPlainHttpRemote,
  listProfiles,
  loadConfig,
  normalizeUrl,
  resolveCredentials,
  resolveUrl,
  saveConfig,
} from './config.js';
import { CliError, ExitCode, usageError } from './errors.js';
import { BUILT_IN_COMMANDS, USAGE, compactHelp, fullHelp, groupHelp, schemaText, toolsText } from './help.js';
import { RestClient } from './http.js';
import { McpClient, type Tool } from './mcp.js';
import { render, resultData } from './output.js';
import { PROJECT_PARAM, SPACE_PARAM, fileWriteRefusal, parseFlags, parseGlobals, parseToolArgs, projectRef, type GlobalOptions } from './params.js';
import { projectIdOf, spaceIdOf } from './projects.js';
import { revokeStoredToken } from './revocation.js';
import type { Runtime } from './runtime.js';
import { BrowserSession, type CreatedToken, type TokenRequest } from './session.js';
import { escapeControls } from './terminal.js';
import { explainRefusal, limitLines } from './token-limits.js';
import { resolveUser, setPassword } from './users.js';

function print(rt: Runtime, text: string): void {
  if (text) {
    rt.stdout(text.endsWith('\n') ? text : `${text}\n`);
  }
}

function version(): string {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  return pkg.version;
}

/** Words before the first flag select the command; the rest is parsed against the selected tool. */
function splitWords(argv: string[]): { words: string[]; flags: string[] } {
  const index = argv.findIndex((arg) => arg.startsWith('-') && arg !== '-');
  return index < 0 ? { words: argv, flags: [] } : { words: argv.slice(0, index), flags: argv.slice(index) };
}

async function catalogue(rt: Runtime, globals: GlobalOptions): Promise<Tool[]> {
  const url = await resolveUrl(rt, globals.url);
  return loadCatalogue(rt, url, async () => {
    const { token } = await resolveCredentials(rt, globals.url);
    return new McpClient(url, token, rt.fetch).listTools();
  }, globals.refresh);
}

const BUILT_INS = new Set(['help', 'tools', 'schema', 'call', 'login', 'logout', 'whoami', 'use', 'profiles', 'version']);

function profileLabel(rt: Runtime): string {
  const profile = activeProfile(rt);
  return profile === DEFAULT_PROFILE ? '' : ` (profile ${profile})`;
}

/** Generated groups named like a built-in command could never be reached, so they are dropped. */
function commandsOf(rt: Runtime, tools: Tool[]): Command[] {
  return deriveCommands(tools).filter((command) => {
    const label = `${command.group} ${command.verb}`;
    const shadowed = BUILT_INS.has(command.group) ? `group ${command.group}` : BUILT_IN_COMMANDS.has(label) ? label : undefined;
    if (!shadowed) {
      return true;
    }
    if (rt.env['KANOP_DEBUG']) {
      rt.stderr(`DEBUG: ${command.tool.name} skipped, ${shadowed} is a built-in command; use kanop call
`);
    }
    return false;
  });
}

function findTool(tools: Tool[], name: string): Tool {
  const tool = tools.find((t) => t.name === name);
  if (!tool) {
    throw usageError(`unknown tool ${name}; see kanop tools (or --refresh)`);
  }
  return tool;
}

async function runTool(rt: Runtime, tool: Tool, flags: string[], context: string, command?: Command, positionals: string[] = []) {
  const sources = { ...rt, allowFileRead: rt.env['KANOP_ALLOW_FILE_READ'] === '1' };
  const { args, globals } = await parseToolArgs(tool, flags, context, sources, await defaultProject(rt), positionals);
  if (globals.help) {
    print(rt, schemaText(tool, command, await defaultProject(rt)));
    return;
  }
  if (globals.save) {
    const refusal = fileWriteRefusal(globals.save, process.cwd());
    if (refusal) {
      throw usageError(`--save: ${globals.save} ${refusal}`);
    }
  }
  const credentials = await resolveCredentials(rt, globals.url);
  const client = new McpClient(credentials.url, credentials.token, rt.fetch);
  let data: unknown;
  try {
    const project = args[PROJECT_PARAM];
    if (typeof project === 'string') {
      args[PROJECT_PARAM] = await projectIdOf(rt, client, credentials, project, globals.refresh);
    }
    const space = args[SPACE_PARAM];
    if (typeof space === 'string') {
      args[SPACE_PARAM] = await spaceIdOf(client, space);
    }
    data = resultData(await client.callTool(tool.name, args), args);
  } catch (error) {
    throw error instanceof CliError && error.exitCode === ExitCode.tool ? await explainRefusal(error, client) : error;
  }
  if (globals.save) {
    data = await saveContent(rt, data, globals.save);
  }
  const options = { json: globals.json, quiet: globals.quiet, tty: rt.stdoutIsTTY };
  print(rt, render(data, globals.fields ? { ...options, fields: globals.fields } : options));
}

/** Writes the base64 `content` of a result (an export, an attachment) to a new file and prints the rest. */
async function saveContent(rt: Runtime, data: unknown, path: string): Promise<unknown> {
  const content = data !== null && typeof data === 'object' ? (data as Record<string, unknown>)['content'] : undefined;
  if (typeof content !== 'string') {
    throw usageError('--save: this command returns no file content');
  }
  try {
    await rt.writeNewFile(path, Buffer.from(content, 'base64'));
  } catch (error) {
    const exists = (error as NodeJS.ErrnoException).code === 'EEXIST';
    throw usageError(`--save: ${exists ? `${path} already exists` : `cannot write file ${path}`}`);
  }
  const { content: _saved, ...rest } = data as Record<string, unknown>;
  return { ...rest, savedTo: path };
}

type Secret = 'token' | 'password';

/**
 * Secrets come from piped stdin only, so they stay out of shell history and process lists. A token is
 * trimmed; a password only loses the line ending the pipe adds, since spaces may belong to it. A leading
 * BOM (Windows PowerShell pipes and editors add one) is never part of either.
 */
async function readSecret(rt: Runtime, what: Secret, usage: string): Promise<string> {
  if (rt.stdinIsTTY) {
    throw usageError(`pipe the ${what}: ${usage}`);
  }
  const raw = (await rt.readStdin()).replace(/^﻿/, '');
  const value = what === 'token' ? raw.trim() : raw.replace(/\r?\n$/, '');
  if (!value) {
    throw usageError(`empty ${what} on stdin`);
  }
  return value;
}

/** `subject` is the whole subject with its verb, e.g. "the token is". */
function warnPlainHttp(rt: Runtime, url: string, subject: string): void {
  if (isPlainHttpRemote(url)) {
    rt.stderr(`WARNING: ${subject} sent over plain http\n`);
  }
}

const LOGIN_USAGE = 'kanop login --url <url> --token-stdin, or kanop login --url <url> --username <u> --password-stdin';
const PASSWORD_ONLY_FLAGS = ['username', 'token-name', 'expires-in-days'];

/** Without --expires-in-days the server applies its default expiry, which always fits its maximum. */
function tokenRequest(rt: Runtime, values: Record<string, unknown>): TokenRequest {
  const name = typeof values['token-name'] === 'string'
    ? values['token-name']
    : `kanop-cli ${activeProfile(rt)} ${new Date(rt.now()).toISOString().slice(0, 10)}`;
  if (values['expires-in-days'] === undefined) {
    return { name };
  }
  const days = Number(values['expires-in-days']);
  if (!Number.isInteger(days) || days < 1) {
    throw usageError('--expires-in-days must be a whole number of days, at least 1');
  }
  return { name, expiresInDays: days };
}

/**
 * Signs in like the browser, mints a token with the MCP and API scopes, checks it with tools/list and lets
 * `keep` store it, then signs out. The session stays open until the token is kept, so a failure at any step
 * revokes it and no token is left that nobody holds.
 */
async function mintToken(
  rt: Runtime, url: string, username: string, password: string, request: TokenRequest,
  keep: (token: string, tools: Tool[]) => Promise<void>,
): Promise<{ created: CreatedToken; tools: Tool[] }> {
  const session = await BrowserSession.signIn(url, rt.fetch, username, password);
  try {
    const created = await session.createToken(request);
    try {
      const tools = await new McpClient(url, created.token, rt.fetch).listTools();
      await keep(created.token, tools);
      return { created, tools };
    } catch (error) {
      await session.revokeToken(created.id).catch(() => {
        rt.stderr(`WARNING: could not revoke the new token "${created.name}" (id ${created.id}); revoke it in Settings > My account > Access tokens\n`);
      });
      throw error;
    }
  } finally {
    await session.signOut();
  }
}

async function login(rt: Runtime, flags: string[]): Promise<void> {
  const { values } = parseFlags(flags, {
    'token-stdin': { type: 'boolean' },
    'password-stdin': { type: 'boolean' },
    username: { type: 'string' },
    'token-name': { type: 'string' },
    'expires-in-days': { type: 'string' },
  }, 'login');
  const globals = parseGlobals(values);
  const withPassword = values['password-stdin'] === true;
  if (withPassword === (values['token-stdin'] === true)) {
    throw usageError(`pass the token or the password on stdin: ${LOGIN_USAGE}`);
  }
  const misplaced = PASSWORD_ONLY_FLAGS.find((flag) => !withPassword && values[flag] !== undefined);
  if (misplaced) {
    throw usageError(`--${misplaced} goes with --password-stdin`);
  }
  const username = typeof values['username'] === 'string' ? values['username'].trim() : '';
  if (withPassword && !username) {
    throw usageError('missing --username');
  }
  const stored = await loadConfig(rt);
  const rawUrl = globals.url ?? rt.env['KANOP_URL'] ?? stored.url;
  if (!rawUrl) {
    throw usageError('missing --url');
  }
  const url = normalizeUrl(rawUrl);
  checkTransport(rt, url);
  const project = stored.url === url && stored.project ? { project: stored.project } : {};
  // Only once the new token is stored: a failed login keeps the previous one working.
  const replaced = (token: string) => (stored.token === token ? Promise.resolve('') : revokeStoredToken(rt, stored, 'previous token'));
  if (withPassword) {
    const request = tokenRequest(rt, values);
    const password = await readSecret(rt, 'password', `kanop login --url <url> --username ${username} --password-stdin < password.txt`);
    warnPlainHttp(rt, url, 'the password is');
    // The catalogue first: a config left holding a revoked token would be worse than a stray cache file.
    const { created, tools } = await mintToken(rt, url, username, password, request, async (token, list) => {
      await storeCatalogue(rt, url, list);
      await saveConfig(rt, { url, token, ...project });
    });
    const expiry = created.expiresAt ? ` expires ${created.expiresAt.slice(0, 10)}` : '';
    const previous = await replaced(created.token);
    print(rt, `logged in to ${url} as ${username} (${tools.length} tools)${profileLabel(rt)}; token "${created.name}"${expiry}; config ${configFile(rt)}${previous}`);
    return;
  }
  const token = await readSecret(rt, 'token', 'kanop login --url <url> --token-stdin < token.txt');
  warnPlainHttp(rt, url, 'the token is');
  const tools = await new McpClient(url, token, rt.fetch).listTools();
  await saveConfig(rt, { url, token, ...project });
  await storeCatalogue(rt, url, tools);
  const previous = await replaced(token);
  print(rt, `logged in to ${url} (${tools.length} tools)${profileLabel(rt)}; config ${configFile(rt)}${previous}`);
}

/** The token is revoked on its server first, so a copy of the config file is useless too. */
async function logout(rt: Runtime): Promise<void> {
  const stored = await loadConfig(rt);
  const revoked = await revokeStoredToken(rt, stored, 'token');
  await deleteConfig(rt);
  await clearProjectKeys(rt);
  print(rt, `logged out${profileLabel(rt)}${revoked}`);
}

/** Administrators only, through REST: passwords never go through MCP tools. */
async function userSetPassword(rt: Runtime, flags: string[]): Promise<void> {
  const { values } = parseFlags(flags, { user: { type: 'string' }, 'password-stdin': { type: 'boolean' } }, 'user set-password');
  const globals = parseGlobals(values);
  const ref = typeof values['user'] === 'string' ? values['user'].trim() : '';
  if (!ref) {
    throw usageError('missing --user <id|username>');
  }
  if (values['password-stdin'] !== true) {
    throw usageError('pass the new password on stdin: kanop user set-password --user <id|username> --password-stdin');
  }
  const password = await readSecret(rt, 'password', `kanop user set-password --user ${ref} --password-stdin < password.txt`);
  const { url, token } = await resolveCredentials(rt, globals.url);
  warnPlainHttp(rt, url, 'the token and the password are');
  const api = new RestClient(url, token, rt.fetch);
  const user = await resolveUser(api, ref);
  await setPassword(api, user, password);
  print(rt, `password set for ${user.username} (id ${user.id}); their access tokens and browser sessions are revoked`);
}

const CURRENT_USER_TOOL = 'get_current_user';

function usernameOf(data: unknown): string | undefined {
  const username = (data as { username?: unknown } | null)?.username;
  return typeof username === 'string' ? username : undefined;
}

/** A tool error is shown as the user so whoami still reports the server, tools and profile; auth and network errors propagate. */
async function currentUser(client: McpClient, tools: Tool[]): Promise<string> {
  if (tools.some((tool) => tool.name === CURRENT_USER_TOOL)) {
    try {
      return usernameOf(resultData(await client.callTool(CURRENT_USER_TOOL, {}))) ?? '(unknown)';
    } catch (error) {
      if (error instanceof CliError && error.exitCode === ExitCode.tool) {
        return `(unknown: ${error.line()})`;
      }
      throw error;
    }
  }
  // Servers without get_current_user: /api/v1/me answers only for tokens that also have kanop.api.
  const me = await client.getJson('/api/v1/me');
  const username = me.ok ? usernameOf(me.data) : undefined;
  if (username) {
    return username;
  }
  return !me.ok && me.reason === 'scope' ? '(unknown: the token has no kanop.api scope)' : '(unknown)';
}

async function whoami(rt: Runtime, globals: GlobalOptions): Promise<void> {
  const { url, token } = await resolveCredentials(rt, globals.url);
  const client = new McpClient(url, token, rt.fetch);
  const tools = await client.listTools();
  await storeCatalogue(rt, url, tools);
  const user = await currentUser(client, tools);
  const limits = await limitLines(client, tools);
  const source = rt.env['KANOP_TOKEN'] ? 'KANOP_TOKEN' : configFile(rt);
  const project = (await defaultProject(rt)) ?? '';
  print(rt, [
    `url\t${url}`, `user\t${user}`, `tools\t${tools.length}`, `token\tfrom ${source}`, ...limits,
    `project\t${project}`, `profile\t${activeProfile(rt)}`,
  ].join('\n'));
}

/** Names, servers and default projects only: tokens are never shown. */
async function profiles(rt: Runtime): Promise<void> {
  const current = activeProfile(rt);
  const rows = (await listProfiles(rt)).map(({ name, config }) =>
    [name === current ? `${name} *` : name, config.url ?? '', config.project ?? ''].join('\t'));
  print(rt, rows.length ? ['profile\turl\tproject', ...rows].join('\n') : 'no profile; run kanop login --url <url> --token-stdin');
}

/** `--profile` applies to every command, so it is taken out wherever it appears. */
function extractProfile(argv: string[]): { argv: string[]; profile?: string } {
  const rest: string[] = [];
  let profile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--profile') {
      profile = argv[++i];
      if (profile === undefined || profile.startsWith('-')) {
        throw usageError('--profile needs a name');
      }
    } else if (arg.startsWith('--profile=')) {
      profile = arg.slice('--profile='.length);
    } else {
      rest.push(arg);
    }
  }
  return profile === undefined ? { argv: rest } : { argv: rest, profile: checkProfileName(profile) };
}

async function use(rt: Runtime, project: string | undefined, flags: string[]): Promise<void> {
  const { values } = parseFlags(flags, { clear: { type: 'boolean' } }, 'use');
  const globals = parseGlobals(values);
  const stored = await loadConfig(rt);
  if (values['clear'] === true) {
    const { project: _dropped, ...rest } = stored;
    await saveConfig(rt, rest);
    print(rt, 'no default project');
    return;
  }
  if (project === undefined) {
    const current = await defaultProject(rt);
    print(rt, current ? `${current}${rt.env['KANOP_PROJECT'] ? ' (KANOP_PROJECT)' : ''}` : 'no default project');
    return;
  }
  const ref = projectRef(project, 'project');
  const credentials = await resolveCredentials(rt, globals.url);
  const id = typeof ref === 'number'
    ? ref
    : await projectIdOf(rt, new McpClient(credentials.url, credentials.token, rt.fetch), credentials, ref, globals.refresh);
  await saveConfig(rt, { ...stored, project: String(ref) });
  print(rt, typeof ref === 'number' ? `default project ${id}` : `default project ${ref} (id ${id})`);
}

async function dispatch(rt: Runtime, argv: string[]): Promise<void> {
  const { words, flags } = splitWords(argv);
  const [first, second, ...extra] = words;
  const simple = () => parseGlobals(parseFlags(flags, {}, first ?? 'kanop').values);

  if ((argv[0] === '--version' && argv.length === 1) || first === 'version') {
    print(rt, version());
    return;
  }
  switch (first) {
    case undefined:
      noCommand(rt, flags);
      return;
    case 'help': {
      const { values } = parseFlags(flags, { compact: { type: 'boolean' } }, 'help');
      const commands = commandsOf(rt, await catalogue(rt, parseGlobals(values)));
      print(
        rt,
        values['compact'] === true
          ? compactHelp(commands, await defaultProject(rt))
          : fullHelp(commands),
      );
      return;
    }
    case 'tools':
      print(rt, toolsText(await catalogue(rt, simple())));
      return;
    case 'schema': {
      const globals = simple();
      const tools = await catalogue(rt, globals);
      if (!second) {
        throw usageError('kanop schema <tool> or kanop schema <group> <verb>');
      }
      const commands = commandsOf(rt, tools);
      const command = extra[0] ? resolveCommand(commands, second, extra[0], flags) : commands.find((c) => c.tool.name === second);
      print(rt, schemaText(command?.tool ?? findTool(tools, second), command, await defaultProject(rt)));
      return;
    }
    case 'call': {
      if (!second) {
        throw usageError('kanop call <tool> [--param value]');
      }
      const tools = await catalogue(rt, globalsFrom(flags));
      await runTool(rt, findTool(tools, second), flags, second, undefined, extra);
      return;
    }
    case 'login':
      await login(rt, flags);
      return;
    case 'logout':
      simple();
      await logout(rt);
      return;
    case 'profiles':
      simple();
      await profiles(rt);
      return;
    case 'use':
      if (extra.length > 0) {
        throw usageError(`unexpected argument ${extra[0]}`);
      }
      await use(rt, second, flags);
      return;
    case 'whoami':
      await whoami(rt, simple());
      return;
    default: {
      if (first === 'user' && second === 'set-password') {
        if (extra.length > 0) {
          throw usageError(`unexpected argument ${extra[0]}`);
        }
        await userSetPassword(rt, flags);
        return;
      }
      const commands = commandsOf(rt, await catalogue(rt, globalsFrom(flags)));
      if (!second) {
        const builtIn = [...BUILT_IN_COMMANDS].filter((label) => label.startsWith(`${first} `)).map((label) => label.split(' ')[1]!);
        const verbs = [...commands.filter((c) => c.group === first).map((c) => c.verb), ...builtIn];
        if (verbs.length && flags.some(isHelpFlag)) {
          print(rt, groupHelp(first, commands));
          return;
        }
        throw usageError(verbs.length ? `${first} <verb>: ${[...new Set(verbs)].join(', ')}` : `unknown command ${first}; see kanop help`);
      }
      const command = resolveCommand(commands, first, second, flags);
      await runTool(rt, command.tool, flags, `${first} ${second}`, command, extra);
    }
  }
}

const isHelpFlag = (flag: string) => flag === '--help' || flag === '-h';

/**
 * Nothing but options: `--help` alone asks for the usage. Anything else is refused, since an option before
 * the command would be dropped without a word, and whether it takes a value is only known from the tool
 * (`--fields id,name task get`).
 */
function noCommand(rt: Runtime, flags: string[]): void {
  if (flags.length === 1 && isHelpFlag(flags[0]!)) {
    print(rt, USAGE);
    return;
  }
  if (flags.length === 0) {
    rt.stderr(`${USAGE}\n`);
    throw usageError('missing command');
  }
  const option = flags[0]!.split('=')[0];
  if (option === '--version') {
    throw usageError('--version takes no other argument');
  }
  throw usageError(`${option} goes after the command: kanop <group> <verb> ${option} ...`);
}

/** Global options needed before the tool is known (catalogue location and refresh); tool flags are parsed later. */
function globalsFrom(flags: string[]): GlobalOptions {
  const urlIndex = flags.findIndex((f) => f === '--url');
  const inline = flags.find((f) => f.startsWith('--url='))?.slice(6);
  const url = inline ?? (urlIndex >= 0 ? flags[urlIndex + 1] : undefined);
  return {
    json: false,
    quiet: false,
    help: false,
    refresh: flags.includes('--refresh'),
    ...(url ? { url } : {}),
  };
}

/**
 * Everything the CLI writes passes through here: names, descriptions and error texts come from the server and
 * must not drive the terminal (cursor moves, window title, OSC 52 clipboard writes).
 */
function terminalSafe(rt: Runtime): Runtime {
  return { ...rt, stdout: (chunk) => rt.stdout(escapeControls(chunk)), stderr: (chunk) => rt.stderr(escapeControls(chunk)) };
}

export async function main(runtime: Runtime, argv: string[]): Promise<number> {
  const rt = terminalSafe(runtime);
  try {
    const extracted = extractProfile(argv);
    await dispatch(extracted.profile === undefined ? rt : { ...rt, profile: extracted.profile }, extracted.argv);
    return ExitCode.ok;
  } catch (error) {
    const cliError = error instanceof CliError
      ? error
      : new CliError('INTERNAL_ERROR', error instanceof Error ? error.message : String(error), ExitCode.tool);
    rt.stderr(`${cliError.line().replace(/\s*[\r\n]+\s*/g, ' ')}\n`);
    return cliError.exitCode;
  }
}
