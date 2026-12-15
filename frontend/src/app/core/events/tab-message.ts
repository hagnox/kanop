// SPDX-License-Identifier: AGPL-3.0-only
import { EventsState, KanopEvent } from '../../model/event';
import { isKanopEvent, isRecord } from './wire';

/** Messages between the tabs of the browser on the events channel (see `Events`). */
export type TabMessageBody =
  | { kind: 'hello'; tab: string; clientId: string }
  | { kind: 'clientIdTaken'; tab: string }
  | { kind: 'who' }
  | { kind: 'watch'; tab: string; projectId: number | null }
  | { kind: 'bye'; tab: string }
  | { kind: 'state'; state: EventsState; lastEventId: string | null }
  | { kind: 'event'; event: KanopEvent; lastEventId: string | null }
  | { kind: 'close' };

/**
 * A message as posted: every tab of the origin shares the channel, whoever it was signed in as
 * (a tab can still run as the previous user after a session change elsewhere), so each message
 * names the user of its sender and a tab acts only on its own user's messages.
 */
export type TabMessage = TabMessageBody & { user: number };

const STATES: readonly string[] = [
  'stopped',
  'connecting',
  'open',
  'retrying',
] satisfies readonly EventsState[];

/**
 * Whether data received on the channel is a message of this build. Every script of the origin
 * can post on the channel, and a tab still running an older build after a deployment may post
 * another shape: anything else is ignored instead of acted upon.
 */
export function isTabMessage(data: unknown): data is TabMessage {
  if (!isRecord(data) || !isId(data['user'])) {
    return false;
  }
  const tab = typeof data['tab'] === 'string';
  const lastEventId = data['lastEventId'] === null || typeof data['lastEventId'] === 'string';
  switch (data['kind']) {
    case 'who':
    case 'close':
      return true;
    case 'clientIdTaken':
    case 'bye':
      return tab;
    case 'hello':
      return tab && typeof data['clientId'] === 'string';
    case 'watch':
      return tab && (data['projectId'] === null || isId(data['projectId']));
    case 'state':
      return typeof data['state'] === 'string' && STATES.includes(data['state']) && lastEventId;
    case 'event':
      return isKanopEvent(data['event']) && lastEventId;
    default:
      return false;
  }
}

function isId(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
