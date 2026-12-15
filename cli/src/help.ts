// SPDX-License-Identifier: AGPL-3.0-only
import { commandLabel, type Command } from './commands.js';
import type { Tool } from './mcp.js';
import { PROJECT_PARAM, paramSpecs, type ParamSpec } from './params.js';

/** Built-in commands living in a generated group; a server tool with the same label is shadowed. */
const BUILT_IN_HELP: Array<{ label: string; flags: string; summary: string }> = [
  {
    label: 'user set-password',
    flags: '--user <id|username> --password-stdin',
    summary: 'Set the password of a user (administrators; the token needs kanop.api).',
  },
];

export const BUILT_IN_COMMANDS: ReadonlySet<string> = new Set(BUILT_IN_HELP.map((c) => c.label));

export const USAGE = `Usage: kanop <group> <verb> [flags]      generated from the server tools
       kanop call <tool> [--param value]  any tool by its name
       kanop login --url <url> --token-stdin | logout | whoami
       kanop login --url <url> --username <u> --password-stdin [--token-name <n>] [--expires-in-days N]
                                             signs in and stores a new token (scopes kanop.mcp, kanop.api)
       kanop user set-password --user <id|username> --password-stdin   administrators
       kanop use <KEY|id> | use --clear      default project for --project (or KANOP_PROJECT)
       kanop profiles                        saved logins, one per user (login --profile <name>)
       kanop tools | schema <tool> | help [--compact] | version

Flags go after the command: kanop <group> <verb> --flag; one placed before it is refused.
Global flags: --json, --fields a,b, -q/--quiet (ids only), --refresh (reload the tool list), --url <url>,
--save <file>: write the base64 content of a result (an export, an attachment) to a new file below the current directory.
--profile <name> (or KANOP_PROFILE): act as the user logged in under that profile; KANOP_URL / KANOP_TOKEN still win.
A stored token is only sent to the URL it was logged in to; another --url or KANOP_URL needs its own login or KANOP_TOKEN.
Plain http only to localhost, 127.x.x.x or [::1] (KANOP_INSECURE_HTTP=1 allows other hosts); redirects are not followed.
logout, and a new login on the same profile, revoke the stored token on the server.
Values: --text @file reads a file below the current directory, up to 1 MB, never .env*, .git/, .ssh/ or other
credential and key files (KANOP_ALLOW_FILE_READ=1 in the environment for files elsewhere), --text - reads stdin, @@x is the literal @x; --flag / --no-flag for
booleans; lists as a,b or repeated flags, lists of objects as JSON (an object or an array, also @file or -); enums are case-insensitive; --project takes an id or a key.
REF: an id or a reference: --story KAN-12, --task KAN-T34, --sprint S7 (or current, next, last), --release R2.
Exit codes: 0 ok, 1 tool error, 2 usage, 3 auth, 4 network. Errors are one line "CODE: message" on stderr.`;

function hint(spec: ParamSpec): string {
  if (spec.type === 'boolean') {
    return '';
  }
  if (spec.enum) {
    return spec.enum.join('|');
  }
  if (spec.type === 'array') {
    if (spec.item?.type === 'object') {
      return 'JSON';
    }
    return spec.item?.enum ? `${spec.item.enum.join('|')},...` : 'a,b';
  }
  if (spec.format === 'date') {
    return 'yyyy-mm-dd';
  }
  return { integer: 'N', reference: 'REF', number: 'X', object: 'JSON', string: 'S' }[spec.type] ?? 'S';
}

function flagUsage(spec: ParamSpec): string {
  const value = hint(spec);
  const flag = `--${spec.flags[0]}${value ? ` ${value}` : ''}`;
  return spec.required ? flag : `[${flag}]`;
}

function oneLine(text: string | undefined): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  const sentence = /^(.*?\.)(\s|$)/.exec(flat)?.[1];
  return sentence ?? flat;
}

function sortCommands(commands: Command[]): Command[] {
  return [...commands].sort((a, b) => commandLabel(a).localeCompare(commandLabel(b)));
}

function commandLines(commands: Command[], builtIns: typeof BUILT_IN_HELP): string {
  return [
    ...sortCommands(commands).map((c) => ({ label: commandLabel(c), summary: oneLine(c.tool.description) })),
    ...builtIns,
  ]
    .sort((a, b) => a.label.localeCompare(b.label))
    .map(({ label, summary }) => `  ${label.padEnd(30)} ${summary}`)
    .join('\n');
}

export function fullHelp(commands: Command[]): string {
  const lines = commandLines(commands, BUILT_IN_HELP);
  return `${USAGE}\n\nCommands (flags: kanop schema <tool> or kanop <group> <verb> --help):\n${lines}`;
}

/** The verbs of one group, for `kanop <group> --help`. */
export function groupHelp(group: string, commands: Command[]): string {
  const lines = commandLines(
    commands.filter((c) => c.group === group),
    BUILT_IN_HELP.filter((c) => c.label.startsWith(`${group} `)),
  );
  return `Usage: kanop ${group} <verb> [flags]\n\nCommands (flags: kanop ${group} <verb> --help):\n${lines}`;
}

/**
 * Short usage text for an agent prompt: conventions, then one line per command with its flags.
 * With a default project, `--project` is shown optional since it is filled in.
 */
export function compactHelp(commands: Command[], defaultProject?: string): string {
  const generated = commands.map((c) => {
    const specs = paramSpecs(c.tool)
      .filter((s) => !(c.qualifier && s.flags[0] === c.qualifier))
      .map((s) => (defaultProject !== undefined && s.name === PROJECT_PARAM ? { ...s, required: false } : s))
      .sort((a, b) => Number(b.required) - Number(a.required));
    const head = commandLabel(c) + (c.qualifier ? ' N' : '');
    return { label: commandLabel(c), line: [head, ...specs.map(flagUsage)].join(' ') };
  });
  const builtIns = BUILT_IN_HELP.map(({ label, flags }) => ({ label, line: `${label} ${flags.replace(/<[^>]+>/g, 'S')}` }));
  const lines = [...generated, ...builtIns].sort((a, b) => a.label.localeCompare(b.label)).map((c) => c.line);
  return [
    'kanop <group> <verb> [flags]; [] optional. Output TSV with header; --fields a,b; --json; -q ids only.',
    'Text: --x @file (relative, no ..) or --x - (stdin). Booleans --flag/--no-flag. Lists a,b; lists of objects JSON. Dates yyyy-mm-dd.',
    `--project takes an id or a key; default: ${defaultProject ?? 'KANOP_PROJECT or kanop use <KEY>'}.`,
    'A positional id or REF stands for the command id flag (story get KAN-7 = --story KAN-7).',
    'Errors on stderr "CODE: message"; exit 1 tool, 2 usage, 3 auth, 4 network.',
    'Passwords only on stdin: login --username S --password-stdin stores a new token; user set-password is for admins.',
    ...lines,
  ].join('\n');
}

function need(spec: ParamSpec, defaultProject?: string): string {
  if (defaultProject !== undefined && spec.name === PROJECT_PARAM) {
    return `optional (default: ${defaultProject})`;
  }
  return spec.required ? 'required' : 'optional';
}

export function schemaText(tool: Tool, command?: Command, defaultProject?: string): string {
  const title = `${tool.name}${command ? ` (kanop ${commandLabel(command)})` : ''}: ${oneLine(tool.description)}`;
  const params = paramSpecs(tool).map((spec) => {
    const value = hint(spec);
    const flag = `--${spec.flags[0]}${value ? ` ${value}` : ''}`;
    return `${flag}\t${need(spec, defaultProject)}\t${oneLine(spec.description)}`;
  });
  return [title, ...params].join('\n');
}

export function toolsText(tools: Tool[]): string {
  return [...tools]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((tool) => `${tool.name}\t${oneLine(tool.description)}`)
    .join('\n');
}
