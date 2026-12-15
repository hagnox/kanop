// SPDX-License-Identifier: AGPL-3.0-only
import { EVENT_TYPES, MAX_WATCHED, isKanopEvent, parseEvent, streamUrl, watchUnion } from './wire';

describe('events wire format', () => {
  it('lists the named events to listen to, per-user ones and reset included', () => {
    expect(EVENT_TYPES).toContain('story.created');
    expect(EVENT_TYPES).toContain('task.moved');
    expect(EVENT_TYPES).toContain('sprint.activated');
    expect(EVENT_TYPES).toContain('member.changed');
    expect(EVENT_TYPES).toContain('membership.changed');
    expect(EVENT_TYPES).toContain('activity.unread');
    expect(EVENT_TYPES).toContain('reset');
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
  });

  it('builds the stream URL with the watched projects and the last event id', () => {
    expect(streamUrl([], null)).toBe('/api/v1/events');
    expect(streamUrl([3, 7], null)).toBe('/api/v1/events?watch=3%2C7');
    expect(streamUrl([], '42')).toBe('/api/v1/events?lastEventId=42');
    expect(streamUrl([3], '42')).toBe('/api/v1/events?watch=3&lastEventId=42');
  });

  it('merges the watched projects: distinct, sorted, within the server limit', () => {
    expect(watchUnion([7, null, 3, 7])).toEqual([3, 7]);
    const many = Array.from({ length: 30 }, (_, index) => 30 - index);
    expect(watchUnion(many)).toHaveLength(MAX_WATCHED);
    expect(watchUnion(many)[0]).toBe(1);
  });

  it('reads the event data and fills what is missing with null', () => {
    expect(parseEvent('story.deleted', '{"projectId":5,"entity":"story","id":4}')).toEqual({
      type: 'story.deleted',
      projectId: 5,
      spaceId: null,
      entity: 'story',
      id: 4,
      change: null,
      actorId: null,
      originClientId: null,
      item: null,
    });
    expect(parseEvent('reset', '')?.type).toBe('reset');
  });

  it('drops data that is not a JSON object', () => {
    expect(parseEvent('story.updated', 'nope')).toBeNull();
    expect(parseEvent('story.updated', '[]')).toBeNull();
    expect(parseEvent('story.updated', 'null')).toBeNull();
    expect(parseEvent('story.updated', '3')).toBeNull();
  });

  it('drops data whose fields do not have the event types', () => {
    expect(parseEvent('story.updated', '{"projectId":"5"}')).toBeNull();
    expect(parseEvent('story.updated', '{"actorId":"bob"}')).toBeNull();
    expect(parseEvent('story.updated', '{"originClientId":7}')).toBeNull();
  });

  it('recognises an event by the type of every field', () => {
    const event = parseEvent('story.updated', '{"projectId":5,"item":{"id":4}}');
    expect(isKanopEvent(event)).toBe(true);
    expect(isKanopEvent({ ...event, id: '4' })).toBe(false);
    expect(isKanopEvent({ ...event, type: undefined })).toBe(false);
    const { item: _, ...withoutItem } = event!;
    expect(isKanopEvent(withoutItem)).toBe(false);
  });
});
