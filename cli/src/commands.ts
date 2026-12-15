// SPDX-License-Identifier: AGPL-3.0-only
import { usageError } from './errors.js';
import type { Tool } from './mcp.js';

export interface Command {
  group: string;
  verb: string;
  /** Entity whose id flag selects this tool among tools sharing group and verb (`task list --sprint`). */
  qualifier?: string;
  tool: Tool;
}

const QUALIFIED_VERBS = new Set(['list', 'get']);

export function singular(word: string): string {
  if (word.endsWith('ies')) {
    return `${word.slice(0, -3)}y`;
  }
  if (/(ss|ch|sh|x)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) {
    return word.slice(0, -1);
  }
  return word;
}

function entityName(tokens: string[]): string {
  return [...tokens.slice(0, -1), singular(tokens.at(-1) ?? '')].join('-');
}

/**
 * Derives `kanop <group> <verb>` aliases from tool names `<verb>_<object...>`:
 * - entities are the one-word objects (`create_task` -> task), plus the objects of create tools
 *   (`create_story_template` -> story-template) and of the list tools that are not qualified;
 * - `list|get_<entity>_<noun>` becomes `<noun> list|get` qualified by the entity (`list_sprint_tasks` -> `task list --sprint`)
 *   when the entity has ids (`get_<entity>` exists or the tool takes `<entity>Id`, the flag that selects it) and `<entity>-<noun>`
 *   is not itself an entity (`get_story_template` -> `story-template get`, `get_scripting_status` -> `scripting get-status`);
 * - otherwise the longest leading entity is the group and the remaining words join the verb
 *   (`update_task_state` -> `task update-state`, `return_story_to_sandbox` -> `story return-to-sandbox`);
 * - an alias claimed by two tools is dropped; both stay reachable with `kanop call`.
 */
export function buildCommands(tools: Tool[]): Command[] {
  const split = tools.map((tool) => {
    const [verb = '', ...rest] = tool.name.split('_');
    return { tool, verb, rest };
  });
  const entities = new Set(split.filter((s) => s.rest.length === 1).map((s) => entityName(s.rest)));
  const readById = new Set(split.filter((s) => s.verb === 'get' && s.rest.length === 1).map((s) => entityName(s.rest)));
  const hasIds = (tool: Tool, entity: string) =>
    readById.has(entity) || Object.hasOwn(tool.inputSchema?.properties ?? {}, `${entity}Id`);
  for (const { verb, rest } of split) {
    if (verb === 'create' && rest.length > 1) {
      entities.add(entityName(rest));
    }
  }
  const qualified = new Set(
    split
      .filter(({ verb, rest }) => QUALIFIED_VERBS.has(verb) && rest.length >= 2)
      .filter(({ tool, rest }) => hasIds(tool, rest[0] ?? '') && !entities.has(entityName(rest)))
      .map((s) => s.tool),
  );
  for (const { tool, verb, rest } of split) {
    if (verb === 'list' && rest.length > 1 && !qualified.has(tool)) {
      entities.add(entityName(rest));
    }
  }

  const commands = split
    .filter(({ verb, rest }) => verb && rest.length > 0)
    .map(({ tool, verb, rest }): Command => {
      if (qualified.has(tool)) {
        return { group: entityName(rest.slice(1)), verb, qualifier: rest[0] ?? '', tool };
      }
      for (let end = rest.length; end > 0; end--) {
        const group = entityName(rest.slice(0, end));
        if (entities.has(group)) {
          return { group, verb: [verb, ...rest.slice(end)].join('-'), tool };
        }
      }
      return { group: entityName(rest), verb, tool };
    });

  const key = (c: Command) => `${c.group} ${c.verb} ${c.qualifier ?? ''}`;
  const counts = new Map<string, number>();
  commands.forEach((c) => counts.set(key(c), (counts.get(key(c)) ?? 0) + 1));
  return commands.filter((c) => counts.get(key(c)) === 1);
}

export function commandLabel(command: Command): string {
  return `${command.group} ${command.verb}${command.qualifier ? ` --${command.qualifier}` : ''}`;
}

function hasFlag(argv: string[], name: string): boolean {
  const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const accepted = new Set([name, `${name}Id`, `${kebab}-id`]);
  return argv.some((arg) => arg.startsWith('--') && accepted.has(arg.slice(2).split('=')[0] ?? ''));
}

/** Picks the command for `<group> <verb>`; qualified variants are chosen by the id flag present in argv. */
export function resolveCommand(commands: Command[], group: string, verb: string, argv: string[]): Command {
  const candidates = commands.filter((c) => c.group === group && c.verb === verb);
  if (candidates.length === 0) {
    const verbs = commands.filter((c) => c.group === group).map((c) => c.verb);
    if (verbs.length === 0) {
      throw usageError(`unknown command ${group}; see kanop help`);
    }
    throw usageError(`unknown command ${group} ${verb}; verbs: ${[...new Set(verbs)].join(', ')}`);
  }
  const qualified = candidates.filter((c) => c.qualifier && hasFlag(argv, c.qualifier));
  if (qualified.length === 1 && qualified[0]) {
    return qualified[0];
  }
  const plain = candidates.find((c) => !c.qualifier);
  if (plain) {
    return plain;
  }
  if (candidates.length === 1 && candidates[0]) {
    return candidates[0];
  }
  const options = candidates.map((c) => `--${c.qualifier}`).join(' or ');
  throw usageError(`${group} ${verb} needs ${options}`);
}
