// SPDX-License-Identifier: AGPL-3.0-only
import { Params } from '@angular/router';
import { AssistantMessage } from '../../model/assistant';
import { backlogLink } from '../backlog/backlog-link';
import { FEATURE_PARAM, TASK_PARAM } from '../details/detail-link';
import { ProjectRef } from '../project/project-ref';

export type AssistantItemKind = 'story' | 'feature' | 'task';

/** An item a tool read or changed, opened in the details drawer of the page that shows it. */
export interface AssistantItemLink {
  kind: AssistantItemKind;
  id: number;
  name: string | null;
  commands: (string | number)[];
  queryParams: Params;
}

const ID_ARGUMENTS: Record<string, AssistantItemKind> = {
  storyId: 'story',
  featureId: 'feature',
  taskId: 'task',
};

const VERBS = /^(get|list|search|read|find|count)_/;

/**
 * The items a tool message names, as links: the ids of its arguments, and the item a create_ tool
 * answered with. Each opens on the page that shows it (stories in the backlog, features in the
 * features window, tasks on the task board), like the search results.
 */
export function assistantItemLinks(
  message: AssistantMessage,
  project: ProjectRef | null,
): AssistantItemLink[] {
  if (project === null || message.role !== 'TOOL') {
    return [];
  }
  const links = new Map<string, AssistantItemLink>();
  const add = (kind: AssistantItemKind, id: unknown, name: string | null) => {
    if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) {
      links.set(`${kind}:${id}`, itemLink(kind, id, name, project));
    }
  };
  const before = parseObject(message.before);
  for (const [argument, kind] of Object.entries(ID_ARGUMENTS)) {
    const id = message.arguments?.[argument];
    add(kind, id, before && before['id'] === id ? textOf(before['name']) : null);
  }
  const created = /^create_(story|feature|task)$/.exec(message.toolName ?? '');
  const result = created && !message.toolError ? parseObject(message.content) : null;
  if (created && result) {
    add(created[1] as AssistantItemKind, result['id'], textOf(result['name']));
  }
  return [...links.values()];
}

function itemLink(
  kind: AssistantItemKind,
  id: number,
  name: string | null,
  projectRef: ProjectRef,
): AssistantItemLink {
  const project = ['/projects', projectRef];
  switch (kind) {
    case 'story':
      return {
        kind,
        id,
        name,
        ...backlogLink(projectRef, { story: id }),
      };
    case 'feature':
      return {
        kind,
        id,
        name,
        commands: [...project, 'features'],
        queryParams: { [FEATURE_PARAM]: id },
      };
    case 'task':
      return { kind, id, name, commands: [...project, 'board'], queryParams: { [TASK_PARAM]: id } };
  }
}

/** What a read tool looks at: `get_sprint` -> `sprint`, `list_acceptance_tests` -> `acceptance_tests`. */
export function toolSubject(toolName: string): string {
  return toolName.replace(VERBS, '');
}

/** The id a read is about, for "Reading sprint 12": the first `...Id` argument but the project's. */
export function toolTargetId(args: Record<string, unknown>): number | null {
  for (const [key, value] of Object.entries(args)) {
    if (key !== 'projectId' && key.endsWith('Id') && typeof value === 'number') {
      return value;
    }
  }
  return null;
}

/** `plan_story` -> `Plan story`, the fallback of the translated tool names. */
export function humanize(name: string): string {
  const words = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function isDeletion(toolName: string | null): boolean {
  return /^(delete|remove)_/.test(toolName ?? '');
}

export function parseObject(text: string | null): Record<string, unknown> | null {
  if (!text) {
    return null;
  }
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
