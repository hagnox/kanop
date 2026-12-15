// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { KanopEvent } from '../../model/event';
import { AuthConfig } from '../../model/user';
import { BACKOFF_MAX_MS } from './backoff';
import { EVENTS_CHANNEL, Events } from './events';
import { MAX_FAILURES } from './stream-connection';
import {
  FakeBroadcastChannel,
  FakeEventSource,
  FakeTab,
  createTab,
  installEventFakes,
  uninstallEventFakes,
} from './testing';

/** The signed-in user of every tab. */
const ME = 1;
/** The user signed in after a session change in another tab. */
const OTHER = 2;

const authConfig = (pushEnabled: boolean): AuthConfig => ({
  registrationEnabled: true,
  pushEnabled,
  oidcProviders: [],
  saml2Providers: [],
});

const storyUpdated = (overrides: Partial<KanopEvent> = {}) => ({
  projectId: 5,
  spaceId: null,
  entity: 'story',
  id: 40,
  change: 'updated',
  actorId: 2,
  originClientId: null,
  item: { id: 40, name: 'Login' },
  ...overrides,
});

describe('Events', () => {
  let http: HttpTestingController;
  let tabs: FakeTab[];

  /**
   * Channel messages and lock grants are asynchronous, and each can trigger others. Steps of 1 ms:
   * the fake clock schedules a 0 ms timer created while it runs timers at the next millisecond.
   */
  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(1);
    }
  }

  function tab(clientId: string): FakeTab {
    const created = createTab(clientId);
    tabs.push(created);
    return created;
  }

  async function started(...clientIds: string[]): Promise<FakeTab[]> {
    const result: FakeTab[] = [];
    for (const clientId of clientIds) {
      const next = tab(clientId);
      next.events.start(ME);
      await settle();
      result.push(next);
    }
    return result;
  }

  /** The checks after a stream error: the session is still open, push is on unless told. */
  function probed(pushEnabled = true): void {
    http.expectOne('/api/v1/me').flush({ id: ME });
    http.expectOne('/api/v1/auth/config').flush(authConfig(pushEnabled));
  }

  function received(target: FakeTab, projectId = 5, entity?: string): KanopEvent[] {
    const list: KanopEvent[] = [];
    target.events.on(projectId, entity).subscribe((event) => list.push(event));
    return list;
  }

  function onlySource(): FakeEventSource {
    const open = FakeEventSource.open();
    expect(open).toHaveLength(1);
    return open[0];
  }

  function param(source: FakeEventSource, name: string): string | null {
    return new URL(source.url, 'http://localhost').searchParams.get(name);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    installEventFakes();
    tabs = [];
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    for (const each of tabs) {
      each.close();
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
    uninstallEventFakes();
  });

  it('is stopped until started', () => {
    const events = TestBed.inject(Events);
    expect(events.state()).toBe('stopped');
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  describe('one connection per browser', () => {
    it('lets the lock holder open the only stream, with credentials', async () => {
      const [a, b] = await started('a', 'b');
      const source = onlySource();
      expect(source.url).toBe('./api/v1/events');
      expect(source.init).toEqual({ withCredentials: true });
      expect(a.events.state()).toBe('connecting');

      source.connect();
      await settle();
      expect(a.events.state()).toBe('open');
      expect(b.events.state()).toBe('open');
    });

    it('gives the state of the stream to a tab opened later', async () => {
      await started('a');
      onlySource().connect();
      await settle();
      const [late] = await started('late');
      expect(late.events.state()).toBe('open');
      expect(FakeEventSource.instances).toHaveLength(1);
    });

    it('relays every event to the other tabs', async () => {
      const [a, b] = await started('a', 'b');
      const inA = received(a);
      const inB = received(b);
      onlySource().emit('story.updated', storyUpdated(), '7');
      await settle();

      expect(inA).toHaveLength(1);
      expect(inB).toEqual([{ type: 'story.updated', ...storyUpdated() }]);
    });

    it('skips in each tab the events of its own changes only', async () => {
      const [a, b] = await started('a', 'b');
      const inA = received(a);
      const inB = received(b);
      const source = onlySource();
      source.emit('story.updated', storyUpdated({ originClientId: 'a', actorId: ME }), '1');
      source.emit(
        'story.deleted',
        storyUpdated({ originClientId: 'b', actorId: ME, item: null }),
        '2',
      );
      await settle();

      expect(inA.map((event) => event.type)).toEqual(['story.deleted']);
      expect(inB.map((event) => event.type)).toEqual(['story.updated']);
    });

    it('does not skip the client id of the tab when another user made the change', async () => {
      const [a] = await started('a');
      const inA = received(a);
      const source = onlySource();
      source.emit('story.updated', storyUpdated({ originClientId: 'a', actorId: ME }), '1');
      source.emit('story.updated', storyUpdated({ originClientId: 'a', actorId: 99 }), '2');
      source.emit('story.updated', storyUpdated({ originClientId: 'a', actorId: null }), '3');
      expect(inA.map((event) => event.actorId)).toEqual([99, null]);
    });

    it('renews the client id of a duplicated tab, which copied the session storage', async () => {
      const [first, copy] = await started('same', 'same');
      expect(copy.clientId.renew).toHaveBeenCalledTimes(1);
      expect(first.clientId.renew).not.toHaveBeenCalled();
    });
  });

  describe('screen API', () => {
    it('filters by project and entity, and passes every reset', async () => {
      const [a] = await started('a');
      const stories = received(a, 5, 'story');
      const project = received(a, 5);
      const other = received(a, 6);
      const unread: KanopEvent[] = [];
      a.events.onUser('activity.unread').subscribe((event) => unread.push(event));
      const source = onlySource();

      source.emit('story.created', storyUpdated({ change: 'created' }), '1');
      source.emit('task.moved', storyUpdated({ entity: 'task', change: 'moved' }), '2');
      source.emit('activity.unread', {}, '3');
      source.emit('reset', '', '4');

      expect(stories.map((event) => event.type)).toEqual(['story.created', 'reset']);
      expect(project.map((event) => event.type)).toEqual(['story.created', 'task.moved', 'reset']);
      expect(other.map((event) => event.type)).toEqual(['reset']);
      expect(unread).toHaveLength(1);
      expect(stories[1]).toEqual({
        type: 'reset',
        projectId: null,
        spaceId: null,
        entity: null,
        id: null,
        change: null,
        actorId: null,
        originClientId: null,
        item: null,
      });
    });

    it('also takes unnamed messages and drops data that is not a JSON object', async () => {
      const [a] = await started('a');
      const list = received(a);
      const source = onlySource();
      source.emit('message', storyUpdated(), '1');
      source.emit('story.updated', '{oops', '2');
      source.emit('story.updated', '[1]', '3');
      expect(list.map((event) => event.type)).toEqual(['message']);
    });
  });

  describe('leader takeover', () => {
    it('reconnects from another tab with the last event id, so nothing is lost', async () => {
      const [a, b] = await started('a', 'b');
      const inB = received(b);
      const first = onlySource();
      first.connect();
      first.emit('story.updated', storyUpdated(), '7');
      first.emit('story.updated', storyUpdated({ id: 41 }), '8');
      await settle();

      a.close();
      await settle();

      expect(first.readyState).toBe(FakeEventSource.CLOSED);
      const second = onlySource();
      expect(param(second, 'lastEventId')).toBe('8');
      second.connect();
      second.emit('story.updated', storyUpdated({ id: 42 }), '9');
      expect(inB.map((event) => event.id)).toEqual([40, 41, 42]);
      expect(b.events.state()).toBe('open');
    });

    it('resumes from the id seen in the state when no event came yet in that tab', async () => {
      const [a] = await started('a');
      const first = onlySource();
      first.emit('story.updated', storyUpdated(), '12');
      const [b] = await started('b');
      a.close();
      await settle();
      expect(param(onlySource(), 'lastEventId')).toBe('12');
      expect(b.events.state()).toBe('connecting');
    });
  });

  describe('watched public projects', () => {
    it('reconnects with the union of the projects the tabs announce', async () => {
      const [a, b, c] = await started('a', 'b', 'c');
      onlySource().emit('story.updated', storyUpdated(), '3');
      await settle();

      b.events.watch(7);
      await settle();
      expect(param(onlySource(), 'watch')).toBe('7');
      expect(param(onlySource(), 'lastEventId')).toBe('3');

      c.events.watch(3);
      await settle();
      expect(param(onlySource(), 'watch')).toBe('3,7');

      const count = FakeEventSource.instances.length;
      a.events.watch(7);
      await settle();
      expect(FakeEventSource.instances).toHaveLength(count);

      c.events.watch(null);
      await settle();
      expect(param(onlySource(), 'watch')).toBe('7');
    });

    it('drops the project of a closed tab', async () => {
      const [, b] = await started('a', 'b');
      b.events.watch(7);
      await settle();
      expect(param(onlySource(), 'watch')).toBe('7');

      b.close();
      await settle();
      expect(param(onlySource(), 'watch')).toBeNull();
    });

    it('collects the projects again after a takeover', async () => {
      const [a, b, c] = await started('a', 'b', 'c');
      b.events.watch(7);
      c.events.watch(3);
      await settle();

      a.close();
      await settle();
      expect(param(onlySource(), 'watch')).toBe('3,7');
      expect(b.events.state()).toBe('connecting');
    });

    it('announces the project of a tab that is not started yet when it starts', async () => {
      await started('a');
      const b = tab('b');
      b.events.watch(9);
      b.events.start(ME);
      await settle();
      expect(param(onlySource(), 'watch')).toBe('9');
    });
  });

  describe('reconnection', () => {
    it('backs off exponentially with jitter, and starts over once connected', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const [a] = await started('a');
      const first = onlySource();
      first.connect();
      first.emit('story.updated', storyUpdated(), '5');

      first.fail();
      expect(first.readyState).toBe(FakeEventSource.CLOSED);
      expect(a.events.state()).toBe('retrying');
      probed();
      await vi.advanceTimersByTimeAsync(499);
      expect(FakeEventSource.open()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      const second = onlySource();
      expect(param(second, 'lastEventId')).toBe('5');
      expect(a.events.state()).toBe('retrying');

      second.fail();
      probed();
      await vi.advanceTimersByTimeAsync(999);
      expect(FakeEventSource.open()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      const third = onlySource();

      third.connect();
      expect(a.events.state()).toBe('open');
      third.fail();
      probed();
      await vi.advanceTimersByTimeAsync(500);
      expect(FakeEventSource.open()).toHaveLength(1);
    });

    it('stays closed in every tab when push is off (the 204 of the kill switch)', async () => {
      const [a, b] = await started('a', 'b');
      onlySource().fail();
      probed(false);
      await settle();

      expect([a.events.state(), b.events.state()]).toEqual(['stopped', 'stopped']);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(FakeEventSource.open()).toHaveLength(0);

      b.events.watch(7);
      const [late] = await started('late');
      expect(FakeEventSource.open()).toHaveLength(0);
      expect(late.events.state()).toBe('stopped');
      http.verify();
    });

    it(`gives up after ${MAX_FAILURES} failures in a row without an open`, async () => {
      vi.spyOn(Math, 'random').mockReturnValue(1);
      const [a] = await started('a');
      for (let failure = 1; failure < MAX_FAILURES; failure++) {
        onlySource().fail();
        probed();
        await vi.advanceTimersByTimeAsync(BACKOFF_MAX_MS);
        expect(a.events.state()).toBe('retrying');
      }

      onlySource().fail();
      probed();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(FakeEventSource.open()).toHaveLength(0);
      expect(a.events.state()).toBe('stopped');
    });

    it('retries when the session check itself fails (network down)', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(1);
      await started('a');
      onlySource().fail();
      http.expectOne('/api/v1/me').error(new ProgressEvent('error'));
      await vi.advanceTimersByTimeAsync(1000);
      expect(FakeEventSource.open()).toHaveLength(1);
    });

    it('stops every tab on a 401 and reports the end of the session', async () => {
      const [a, b] = await started('a', 'b');
      const ended = { a: 0, b: 0 };
      a.events.signedOut.subscribe(() => ended.a++);
      b.events.signedOut.subscribe(() => ended.b++);

      onlySource().fail();
      http.expectOne('/api/v1/me').flush(null, { status: 401, statusText: 'Unauthorized' });
      await settle();

      expect(a.events.state()).toBe('stopped');
      expect(b.events.state()).toBe('stopped');
      expect(ended).toEqual({ a: 1, b: 1 });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(FakeEventSource.open()).toHaveLength(0);
      http.verify();
    });

    it('ends the session when the session check answers for another user', async () => {
      const [a, b] = await started('a', 'b');
      const ended = { a: 0, b: 0 };
      a.events.signedOut.subscribe(() => ended.a++);
      b.events.signedOut.subscribe(() => ended.b++);

      onlySource().fail();
      http.expectOne('/api/v1/me').flush({ id: OTHER });
      await settle();

      expect([a.events.state(), b.events.state()]).toEqual(['stopped', 'stopped']);
      expect(ended).toEqual({ a: 1, b: 1 });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(FakeEventSource.open()).toHaveLength(0);
      http.verify();
    });

    it('stops retrying when stopped', async () => {
      const [a] = await started('a');
      onlySource().fail();
      probed();
      a.events.stop();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(FakeEventSource.open()).toHaveLength(0);
    });
  });

  describe('sign-out', () => {
    it('in a follower tab closes the stream of the leader and stops every tab', async () => {
      const [a, b, c] = await started('a', 'b', 'c');
      const ended: string[] = [];
      for (const [name, each] of [
        ['a', a],
        ['b', b],
        ['c', c],
      ] as const) {
        each.events.signedOut.subscribe(() => ended.push(name));
      }
      onlySource().connect();

      b.events.stop();
      await settle();

      expect(FakeEventSource.open()).toHaveLength(0);
      expect([a, b, c].map((each) => each.events.state())).toEqual([
        'stopped',
        'stopped',
        'stopped',
      ]);
      expect(ended).toEqual(['a', 'c']);
    });

    it('in the leader tab stops the others, none taking the stream over', async () => {
      const [a, b] = await started('a', 'b');
      a.events.stop();
      await settle();
      expect(b.events.state()).toBe('stopped');
      expect(FakeEventSource.open()).toHaveLength(0);
    });

    it('can start again after a sign-in', async () => {
      const [a] = await started('a');
      a.events.stop();
      a.events.start(ME);
      await settle();
      expect(FakeEventSource.open()).toHaveLength(1);
    });

    it('starts the next session live, without the last event id', async () => {
      const [a] = await started('a');
      onlySource().emit('story.updated', storyUpdated(), '7');
      a.events.stop();
      a.events.start(ME);
      await settle();
      expect(param(onlySource(), 'lastEventId')).toBeNull();
    });

    it('forgets the last event id when another tab signs out', async () => {
      const [a, b] = await started('a', 'b');
      onlySource().emit('story.updated', storyUpdated(), '7');
      await settle();
      b.events.stop();
      await settle();

      a.events.start(ME);
      await settle();
      expect(param(onlySource(), 'lastEventId')).toBeNull();
    });
  });

  describe('channel messages', () => {
    it('ignores what this build does not understand', async () => {
      const [a, b] = await started('a', 'b');
      const inB = received(b);
      onlySource().connect();
      await settle();
      const count = FakeEventSource.instances.length;
      const other = new FakeBroadcastChannel(EVENTS_CHANNEL);
      const event = { type: 'story.updated', ...storyUpdated() };
      for (const data of [
        null,
        'close',
        { kind: 'unknown' },
        { kind: 'watch', tab: 'x', projectId: '7' },
        { kind: 'watch', tab: 'x', projectId: -7 },
        { kind: 'state', state: 'hacked', lastEventId: null },
        { kind: 'event', event: { ...event, actorId: 'bob' }, lastEventId: '9' },
        { kind: 'event', event, lastEventId: 9 },
      ]) {
        other.postMessage(data);
      }
      await settle();

      expect(FakeEventSource.instances).toHaveLength(count);
      expect([a.events.state(), b.events.state()]).toEqual(['open', 'open']);
      expect(inB).toHaveLength(0);

      other.postMessage({ kind: 'watch', tab: 'x', projectId: 7, user: ME });
      other.postMessage({ kind: 'event', event, lastEventId: '9', user: ME });
      await settle();
      expect(param(onlySource(), 'watch')).toBe('7');
      expect(inB).toHaveLength(1);
    });

    it('ignores the messages of a tab running as another user', async () => {
      const [a, b] = await started('a', 'b');
      const inB = received(b);
      onlySource().connect();
      await settle();
      const other = new FakeBroadcastChannel(EVENTS_CHANNEL);
      const event = { type: 'story.updated', ...storyUpdated() };
      other.postMessage({ kind: 'watch', tab: 'x', projectId: 7, user: OTHER });
      other.postMessage({ kind: 'event', event, lastEventId: '9', user: OTHER });
      other.postMessage({ kind: 'close', user: OTHER });
      await settle();

      expect(param(onlySource(), 'watch')).toBeNull();
      expect(inB).toHaveLength(0);
      expect([a.events.state(), b.events.state()]).toEqual(['open', 'open']);
    });

    it('keeps a tab of another user out of the relay', async () => {
      await started('a');
      const late = tab('late');
      late.events.start(OTHER);
      await settle();
      const inLate = received(late);
      onlySource().emit('story.updated', storyUpdated(), '3');
      await settle();

      expect(FakeEventSource.instances).toHaveLength(1);
      expect(inLate).toHaveLength(0);
      expect(late.events.state()).toBe('connecting');
    });
  });

  describe('page lifecycle', () => {
    it('gives the stream away on pagehide and joins again when the page comes back', async () => {
      const [a] = await started('a');
      const first = onlySource();
      first.emit('story.updated', storyUpdated(), '4');

      dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      expect(first.readyState).toBe(FakeEventSource.CLOSED);
      expect(a.events.state()).toBe('stopped');

      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
      await settle();
      expect(FakeEventSource.open()).toHaveLength(0);

      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      await settle();
      expect(param(onlySource(), 'lastEventId')).toBe('4');
    });

    it('does not start on pageshow when it was not running', async () => {
      tab('a');
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      await settle();
      expect(FakeEventSource.instances).toHaveLength(0);
    });
  });

  describe('without Web Locks', () => {
    beforeEach(() => installEventFakes({ shared: false }));

    it('opens one stream per tab and shares nothing', async () => {
      const [a, b] = await started('a', 'b');
      const inA = received(a);
      const inB = received(b);
      const sources = FakeEventSource.open();
      expect(sources).toHaveLength(2);
      expect(FakeBroadcastChannel.instances).toHaveLength(0);

      sources[0].emit('story.updated', storyUpdated(), '1');
      await settle();
      expect(inA).toHaveLength(1);
      expect(inB).toHaveLength(0);

      a.events.stop();
      expect(sources[0].readyState).toBe(FakeEventSource.CLOSED);
      expect(sources[1].readyState).not.toBe(FakeEventSource.CLOSED);
    });

    it('still watches its own project', async () => {
      const [a] = await started('a');
      a.events.watch(7);
      expect(param(onlySource(), 'watch')).toBe('7');
    });
  });

  it('falls back to one stream per tab without BroadcastChannel', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    await started('a', 'b');
    expect(FakeEventSource.open()).toHaveLength(2);
  });
});
