// SPDX-License-Identifier: AGPL-3.0-only
import { isTabMessage } from './tab-message';

const event = {
  type: 'story.updated',
  projectId: 5,
  entity: 'story',
  id: 4,
  change: 'updated',
  actorId: 2,
  originClientId: null,
  item: null,
};

const user = 3;

describe('isTabMessage', () => {
  it('accepts every message of this build', () => {
    for (const message of [
      { kind: 'hello', tab: 't', clientId: 'c', user },
      { kind: 'clientIdTaken', tab: 't', user },
      { kind: 'who', user },
      { kind: 'watch', tab: 't', projectId: 7, user },
      { kind: 'watch', tab: 't', projectId: null, user },
      { kind: 'bye', tab: 't', user },
      { kind: 'state', state: 'open', lastEventId: '12', user },
      { kind: 'state', state: 'stopped', lastEventId: null, user },
      { kind: 'event', event, lastEventId: '12', user },
      { kind: 'close', user },
    ]) {
      expect(isTabMessage(message), JSON.stringify(message)).toBe(true);
    }
  });

  it('rejects anything else', () => {
    for (const message of [
      undefined,
      null,
      'close',
      42,
      [{ kind: 'close', user }],
      { kind: 'unknown', user },
      { kind: 'hello', tab: 't', user },
      { kind: 'bye', user },
      { kind: 'watch', tab: 't', user },
      { kind: 'watch', tab: 't', projectId: '7', user },
      { kind: 'watch', tab: 't', projectId: 0, user },
      { kind: 'watch', tab: 't', projectId: 1.5, user },
      { kind: 'state', state: 'hacked', lastEventId: null, user },
      { kind: 'state', state: 'open', lastEventId: 12, user },
      { kind: 'event', event: { ...event, projectId: '5' }, lastEventId: null, user },
      { kind: 'event', event: { type: 'story.updated' }, lastEventId: null, user },
      { kind: 'event', event, lastEventId: undefined, user },
    ]) {
      expect(isTabMessage(message), JSON.stringify(message)).toBe(false);
    }
  });

  it('rejects a message that does not name the user of its sender', () => {
    for (const message of [
      { kind: 'close' },
      { kind: 'close', user: null },
      { kind: 'close', user: '3' },
      { kind: 'close', user: 0 },
      { kind: 'close', user: 2.5 },
    ]) {
      expect(isTabMessage(message), JSON.stringify(message)).toBe(false);
    }
  });
});
