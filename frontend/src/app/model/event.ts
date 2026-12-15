// SPDX-License-Identifier: AGPL-3.0-only
/** Events sent to one user only, outside any project stream filter. */
export type UserEventType = 'membership.changed' | 'activity.unread' | 'docSpaceMembership.changed';

/**
 * A server-sent event of `GET /api/v1/events`: the SSE event name plus its JSON data. `reset`
 * carries no data (every field null): the screen refetches what it shows.
 */
export interface KanopEvent<T = unknown> {
  /** `<entity>.<change>`, `reset` or a {@link UserEventType}. */
  type: string;
  projectId: number | null;
  /** The documentation space of a space page or of the space itself, null otherwise. */
  spaceId?: number | null;
  entity: string | null;
  id: number | null;
  change: string | null;
  actorId: number | null;
  /** `X-Kanop-Client` of the request that made the change, null for the CLI or a script. */
  originClientId: string | null;
  /** The REST DTO of the item, null for a deletion. */
  item: T | null;
}

/** `open`: the stream is live; `retrying`: it dropped and reconnects after a delay. */
export type EventsState = 'stopped' | 'connecting' | 'open' | 'retrying';
