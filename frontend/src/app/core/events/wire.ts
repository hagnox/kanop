// SPDX-License-Identifier: AGPL-3.0-only
import { KanopEvent, UserEventType } from '../../model/event';

export const EVENTS_URL = '/api/v1/events';
export const CLIENT_HEADER = 'X-Kanop-Client';
/** Server limit on `?watch=` (push.md, R.2). */
export const MAX_WATCHED = 20;

export const EVENT_ENTITIES = [
  'story',
  'task',
  'feature',
  'acceptanceTest',
  'sprint',
  'release',
  'comment',
  'boardColumn',
  'member',
  'team',
  'project',
  'activity',
  'retrospective',
  'pokerVote',
  'docPage',
  'docAttachment',
  'docSpace',
  'attachment',
] as const;

export const EVENT_CHANGES = [
  'created',
  'updated',
  'deleted',
  'moved',
  'ranked',
  'changed',
  'activated',
  'closed',
  'bulk',
] as const;

export const USER_EVENT_TYPES: readonly UserEventType[] = [
  'membership.changed',
  'activity.unread',
  'docSpaceMembership.changed',
];
export const RESET_EVENT = 'reset';

/** Events of `projectId` (of `entity` only, when given), plus every `reset`. */
export function forProject(event: KanopEvent, projectId: number, entity?: string): boolean {
  return (
    event.type === RESET_EVENT ||
    (event.projectId === projectId && (!entity || event.entity === entity))
  );
}

/** Events of the documentation space `spaceId` (of `entity` only, when given), plus every `reset`. */
export function forSpace(event: KanopEvent, spaceId: number, entity?: string): boolean {
  return (
    event.type === RESET_EVENT ||
    (event.spaceId === spaceId && (!entity || event.entity === entity))
  );
}

/**
 * Every SSE event name the browser listens to. EventSource has no wildcard listener: a named event
 * missing from this list is never received (contract addition for R.2, see push.md).
 */
export const EVENT_TYPES: readonly string[] = [
  ...EVENT_ENTITIES.flatMap((entity) => EVENT_CHANGES.map((change) => `${entity}.${change}`)),
  ...USER_EVENT_TYPES,
  RESET_EVENT,
];

/** `watch` lists the public projects to follow without being a member, `lastEventId` resumes. */
export function streamUrl(watch: readonly number[], lastEventId: string | null): string {
  const params = new URLSearchParams();
  if (watch.length > 0) {
    params.set('watch', watch.join(','));
  }
  if (lastEventId) {
    params.set('lastEventId', lastEventId);
  }
  const query = params.toString();
  return query ? `${EVENTS_URL}?${query}` : EVENTS_URL;
}

/** Sorted distinct project ids, at most {@link MAX_WATCHED}. */
export function watchUnion(projectIds: Iterable<number | null>): number[] {
  const ids = new Set<number>();
  for (const id of projectIds) {
    if (id !== null) {
      ids.add(id);
    }
  }
  return [...ids].sort((a, b) => a - b).slice(0, MAX_WATCHED);
}

/** A JSON object, not an array. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nullable(value: unknown, type: 'number' | 'string'): boolean {
  return value === null || typeof value === type;
}

/** Every field of {@link KanopEvent} present, with its type. */
export function isKanopEvent(value: unknown): value is KanopEvent {
  return (
    isRecord(value) &&
    typeof value['type'] === 'string' &&
    nullable(value['projectId'], 'number') &&
    nullable(value['spaceId'] ?? null, 'number') &&
    nullable(value['entity'], 'string') &&
    nullable(value['id'], 'number') &&
    nullable(value['change'], 'string') &&
    nullable(value['actorId'], 'number') &&
    nullable(value['originClientId'], 'string') &&
    'item' in value
  );
}

/** The event of an SSE message, or null when its data is not a JSON object of the event shape. */
export function parseEvent(type: string, data: string): KanopEvent | null {
  let body: Partial<KanopEvent> = {};
  if (data) {
    try {
      const parsed: unknown = JSON.parse(data);
      if (!isRecord(parsed)) {
        return null;
      }
      body = parsed as Partial<KanopEvent>;
    } catch {
      return null;
    }
  }
  const event = {
    type,
    projectId: body.projectId ?? null,
    spaceId: body.spaceId ?? null,
    entity: body.entity ?? null,
    id: body.id ?? null,
    change: body.change ?? null,
    actorId: body.actorId ?? null,
    originClientId: body.originClientId ?? null,
    item: body.item ?? null,
  };
  return isKanopEvent(event) ? event : null;
}
