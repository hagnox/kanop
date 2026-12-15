// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import { Browser, BrowserContext, Page, Request } from '@playwright/test';
import { CLIENT_HEADER, EVENTS_URL, EVENT_TYPES } from '../src/app/core/events/wire';
import { KanopEvent } from '../src/app/model/event';
import { Api, TestProject, app, expect, instanceKey, openAs, test, uniq } from './fixtures';

// Literals rather than imports: `events.ts` and `client-id.ts` load Angular, the test runner cannot.
const CHANNEL = instanceKey('kanop-events');
const CLIENT_ID_KEY = 'kn-client-id';

type Recorded =
  | { via: 'stream'; source: number; type: string; data: string; lastEventId: string }
  | { via: 'channel'; data: unknown };

interface EventLog {
  sources: { source: EventSource; url: string; at: number }[];
  messages: Recorded[];
  channel: BroadcastChannel;
}

declare global {
  interface Window {
    __knEvents: EventLog;
  }
}

/**
 * Init script: records every message of the EventSources the page opens (all the event names the
 * app listens to) and every message on the events channel, through a channel instance of its own.
 * A channel instance receives the posts of the other instances of the same page, so the leader's
 * log holds its own relays too.
 */
function recordEvents({ types, channel }: { types: readonly string[]; channel: string }): void {
  const sources: EventLog['sources'] = [];
  const messages: Recorded[] = [];
  const Native = window.EventSource;
  window.EventSource = class extends Native {
    constructor(url: string | URL, init?: EventSourceInit) {
      super(url, init);
      const source = sources.push({ source: this, url: String(url), at: messages.length }) - 1;
      const record = (event: Event) => {
        const { type, data, lastEventId } = event as MessageEvent<string>;
        messages.push({ via: 'stream', source, type, data, lastEventId });
      };
      for (const type of ['message', ...types]) {
        this.addEventListener(type, record);
      }
    }
  };
  const recorder = new BroadcastChannel(channel);
  recorder.onmessage = (message: MessageEvent<unknown>) =>
    messages.push({ via: 'channel', data: message.data });
  window.__knEvents = { sources, messages, channel: recorder };
}

/** A recorded message: `kind` is `event` for every stream message, else the channel message kind. */
interface Seen {
  index: number;
  via: 'stream' | 'channel';
  source: number | null;
  kind: string;
  type: string | null;
  projectId: number | null;
  entity: string | null;
  id: number | null;
  change: string | null;
  actorId: number | null;
  originClientId: string | null;
  lastEventId: string | null;
  raw: string;
}

function fields(event: Partial<KanopEvent>) {
  return {
    projectId: event.projectId ?? null,
    entity: event.entity ?? null,
    id: event.id ?? null,
    change: event.change ?? null,
    actorId: event.actorId ?? null,
    originClientId: event.originClientId ?? null,
  };
}

async function received(page: Page): Promise<Seen[]> {
  const messages = await page.evaluate(() => window.__knEvents.messages);
  return messages.map((message, index): Seen => {
    if (message.via === 'stream') {
      return {
        index,
        via: 'stream',
        source: message.source,
        kind: 'event',
        type: message.type,
        ...fields(message.data ? (JSON.parse(message.data) as Partial<KanopEvent>) : {}),
        lastEventId: message.lastEventId || null,
        raw: message.data,
      };
    }
    const data = message.data as {
      kind?: string;
      event?: KanopEvent;
      lastEventId?: string | null;
    };
    return {
      index,
      via: 'channel',
      source: null,
      kind: data.kind ?? '',
      type: data.event?.type ?? null,
      ...fields(data.event ?? {}),
      lastEventId: data.lastEventId ?? null,
      raw: JSON.stringify(data),
    };
  });
}

/** The events of a page that announce the creation of a story, through one path. */
async function storyCreated(page: Page, via: Seen['via'], storyId: number): Promise<Seen[]> {
  return (await received(page)).filter(
    (seen) =>
      seen.via === via &&
      seen.kind === 'event' &&
      seen.type === 'story.created' &&
      seen.id === storyId,
  );
}

async function sources(page: Page) {
  return page.evaluate(() =>
    window.__knEvents.sources.map(({ source, url, at }) => ({
      url,
      at,
      open: source.readyState === EventSource.OPEN,
      closed: source.readyState === EventSource.CLOSED,
    })),
  );
}

const openStreams = async (page: Page) => (await sources(page)).filter((s) => s.open).length;
const liveStreams = async (page: Page) => (await sources(page)).filter((s) => !s.closed).length;

/** The tab joined the channel and the leader answered its `hello` with the stream state. */
async function joined(page: Page): Promise<boolean> {
  const kinds = (await received(page)).filter((s) => s.via === 'channel').map((s) => s.kind);
  const hello = kinds.indexOf('hello');
  return hello >= 0 && kinds.indexOf('state', hello) > hello;
}

const clientId = (page: Page) => page.evaluate((key) => sessionStorage.getItem(key), CLIENT_ID_KEY);

const isStreamUrl = (url: string | URL) => new URL(url).pathname.endsWith(EVENTS_URL);

/** The `/api/v1/events` requests of a browser context, and those still streaming. */
function trackStreamRequests(context: BrowserContext) {
  const started: Request[] = [];
  const ended = new Set<Request>();
  context.on('request', (request) => {
    if (isStreamUrl(request.url())) {
      started.push(request);
    }
  });
  context.on('requestfinished', (request) => ended.add(request));
  context.on('requestfailed', (request) => ended.add(request));
  return {
    started: () => started.length,
    open: () => started.filter((request) => !ended.has(request)).length,
  };
}

const backlogUrl = (project: TestProject) => `/projects/${project.id}/backlog`;
// The address of the backlog once it is open: the project pages replace the id by the key.
const backlogKeyUrl = (project: TestProject) => `/projects/${project.pkey}/backlog`;

async function record(context: BrowserContext): Promise<void> {
  await context.addInitScript(recordEvents, { types: EVENT_TYPES, channel: CHANNEL });
}

/** A browser of another user, with its stream open on `path`. */
async function otherBrowser(browser: Browser, api: Api, path: string) {
  const context = await browser.newContext();
  await record(context);
  const page = await context.newPage();
  await openAs(page, api, path);
  await expect.poll(() => openStreams(page)).toBe(1);
  return { context, page };
}

/** Two tabs of one browser on the project: the first leads, the second has joined. */
async function twoTabs(context: BrowserContext, api: Api, project: TestProject) {
  await record(context);
  const requests = trackStreamRequests(context);
  const leader = await context.newPage();
  await openAs(leader, api, backlogUrl(project));
  await expect.poll(() => openStreams(leader)).toBe(1);
  const follower = await context.newPage();
  await follower.goto(app(backlogUrl(project)));
  await expect.poll(() => joined(follower)).toBe(true);
  return { leader, follower, requests };
}

const tabId = (prefix: string) => `${prefix}-${randomBytes(6).toString('hex')}`;

test.describe('real-time stream', () => {
  test('two tabs share one stream: the leader relays, own changes carry the tab id', async ({
    context,
    newUser,
  }) => {
    const a = await newUser();
    const b = await newUser();
    const project = await a.api.createProject({ privateProject: true });
    await a.api.setRoles(project.id, b.user.id, ['TEAM_MEMBER']);
    const { leader, follower, requests } = await twoTabs(context, a.api, project);

    await test.step('one stream for the browser', async () => {
      expect(requests.started()).toBe(1);
      expect(requests.open()).toBe(1);
      expect(await sources(follower)).toEqual([]);
    });

    await test.step("another member's change reaches both tabs", async () => {
      const bClient = tabId('b');
      const story = await b.api.createStory(project.id, { headers: { [CLIENT_HEADER]: bClient } });
      await expect
        .poll(async () => (await storyCreated(leader, 'stream', story.id)).length)
        .toBe(1);
      await expect
        .poll(async () => (await storyCreated(follower, 'channel', story.id)).length)
        .toBe(1);
      const expected = {
        projectId: project.id,
        entity: 'story',
        id: story.id,
        change: 'created',
        actorId: b.user.id,
        originClientId: null,
      };
      expect((await storyCreated(leader, 'stream', story.id))[0]).toMatchObject(expected);
      expect((await storyCreated(follower, 'channel', story.id))[0]).toMatchObject(expected);

      // The bell refreshes on activity.unread: the app of each tab handled the event.
      await expect(leader.getByTestId('kn-shell-notifications-count')).toHaveText('1');
      await expect(follower.getByTestId('kn-shell-notifications-count')).toHaveText('1');

      // The id is echoed to the actor's streams only.
      for (const page of [leader, follower]) {
        const seen = await received(page);
        expect(seen.filter((s) => s.raw.includes(bClient))).toEqual([]);
      }
      expect(await sources(follower)).toEqual([]);
      expect(requests.started()).toBe(1);
      expect(requests.open()).toBe(1);
    });

    await test.step('an own change carries the id of the tab that made it', async () => {
      const leaderClient = await clientId(leader);
      const followerClient = await clientId(follower);
      expect(leaderClient).toBeTruthy();
      expect(followerClient).toBeTruthy();
      expect(followerClient).not.toBe(leaderClient);

      // Through the UI of the leader: skipped there (its id, its user), kept by the follower.
      const posted = leader.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname.endsWith(`/api/v1/projects/${project.id}/stories`),
      );
      await leader.getByTestId('kn-project-backlog-create-story-button').click();
      await leader.getByTestId('kn-story-create-name-input').fill(uniq('own'));
      await leader.getByTestId('kn-story-create-submit-button').click();
      const response = await posted;
      expect(response.ok()).toBe(true);
      expect(response.request().headers()[CLIENT_HEADER.toLowerCase()]).toBe(leaderClient);
      const fromUi = (await response.json()) as { id: number };
      await expect
        .poll(async () => (await storyCreated(follower, 'channel', fromUi.id)).length)
        .toBe(1);
      const ownUi = { id: fromUi.id, actorId: a.user.id, originClientId: leaderClient };
      expect(await storyCreated(leader, 'stream', fromUi.id)).toEqual([
        expect.objectContaining(ownUi),
      ]);
      expect(await storyCreated(follower, 'channel', fromUi.id)).toEqual([
        expect.objectContaining(ownUi),
      ]);

      // With the follower's id: kept by the leader, skipped by the follower.
      const fromApi = await a.api.createStory(project.id, {
        headers: { [CLIENT_HEADER]: followerClient! },
      });
      await expect
        .poll(async () => (await storyCreated(follower, 'channel', fromApi.id)).length)
        .toBe(1);
      const ownApi = { id: fromApi.id, actorId: a.user.id, originClientId: followerClient };
      expect(await storyCreated(leader, 'stream', fromApi.id)).toEqual([
        expect.objectContaining(ownApi),
      ]);
      expect(await storyCreated(follower, 'channel', fromApi.id)).toEqual([
        expect.objectContaining(ownApi),
      ]);

      // The tab ids did not change on the way (a duplicated-tab renewal would).
      expect(await clientId(leader)).toBe(leaderClient);
      expect(await clientId(follower)).toBe(followerClient);
      expect(requests.started()).toBe(1);
    });
  });

  test('the tab taking over from a closed leader resumes from the last event id', async ({
    browser,
    context,
    newUser,
  }) => {
    const a = await newUser();
    const b = await newUser();
    const project = await a.api.createProject({ privateProject: true });
    await a.api.setRoles(project.id, b.user.id, ['TEAM_MEMBER']);
    // B's stream stays open: the server records changes only while some stream is open.
    const other = await otherBrowser(browser, b.api, backlogUrl(project));
    const { leader, follower, requests } = await twoTabs(context, a.api, project);
    const bClient = tabId('b');
    const create = () => b.api.createStory(project.id, { headers: { [CLIENT_HEADER]: bClient } });

    const before = await create();
    await expect
      .poll(async () => (await storyCreated(follower, 'channel', before.id)).length)
      .toBe(1);

    // The new leader's stream is held until B's next change is committed: it must come by replay.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await follower.route(isStreamUrl, async (route) => {
      await gate;
      await route.continue();
    });
    const closedAt = Date.now();
    const takeover = follower.waitForRequest((request) => isStreamUrl(request.url()), {
      timeout: 5_000,
    });
    await leader.close();
    const request = await takeover;
    test.info().annotations.push({
      type: 'takeover',
      description: `new stream requested ${Date.now() - closedAt} ms after the leader closed`,
    });

    const during = await create();
    release();
    await expect.poll(() => openStreams(follower)).toBe(1);
    const after = await create();

    const [stream] = await sources(follower);
    // The page opens its stream with a URL relative to the document base (the server's base path).
    const documentBase = await follower.evaluate(() => document.baseURI);
    expect(new URL(stream.url, documentBase).href).toBe(request.url());
    const resumedFrom = new URL(request.url()).searchParams.get('lastEventId');
    const relayed = (await received(follower)).filter(
      (seen) => seen.via === 'channel' && seen.index < stream.at && seen.lastEventId !== null,
    );
    expect(resumedFrom).not.toBeNull();
    expect(resumedFrom).toBe(relayed.at(-1)?.lastEventId);

    for (const story of [during, after]) {
      await expect
        .poll(async () => (await storyCreated(follower, 'stream', story.id)).length)
        .toBe(1);
    }
    const replayed = (await received(follower)).filter((seen) => seen.via === 'stream');
    expect(replayed.filter((seen) => seen.type === 'reset')).toEqual([]);
    for (const seen of replayed) {
      expect(BigInt(seen.lastEventId!)).toBeGreaterThan(BigInt(resumedFrom!));
    }
    expect(await liveStreams(follower)).toBe(1);
    expect(requests.started()).toBe(2);

    // Control: B, the actor, does get its own tab id back.
    for (const story of [before, during, after]) {
      await expect
        .poll(async () => (await storyCreated(other.page, 'stream', story.id))[0]?.originClientId)
        .toBe(bClient);
    }
    await other.context.close();
  });

  for (const where of ['leader', 'follower'] as const) {
    test(`signing out in the ${where} tab closes the stream and sends the other tab to login`, async ({
      context,
      newUser,
    }) => {
      const a = await newUser();
      const project = await a.api.createProject({ privateProject: true });
      const { leader, follower, requests } = await twoTabs(context, a.api, project);
      const [signingOut, other] = where === 'leader' ? [leader, follower] : [follower, leader];

      await signingOut.getByTestId('kn-shell-user-menu-button').click();
      await signingOut.getByTestId('kn-shell-logout-button').click();
      await expect(signingOut).toHaveURL(/\/login(\?|$)/);
      await expect(other).toHaveURL(
        `login?returnUrl=${encodeURIComponent(backlogKeyUrl(project))}`,
      );
      await expect
        .poll(async () => (await liveStreams(leader)) + (await liveStreams(follower)))
        .toBe(0);
      await expect.poll(() => requests.open()).toBe(0);
    });
  }

  test('a user outside a private project receives none of its events, even watching it', async ({
    browser,
    context,
    newUser,
  }) => {
    const a = await newUser();
    const c = await newUser();
    const secret = await a.api.createProject({ privateProject: true });
    const own = await c.api.createProject({ privateProject: true });
    await record(context);
    const aTab = await context.newPage();
    await openAs(aTab, a.api, backlogUrl(secret));
    await expect.poll(() => openStreams(aTab)).toBe(1);

    const outsider = await otherBrowser(browser, c.api, '/projects');
    await outsider.page.evaluate(
      (url) => void new EventSource(url, { withCredentials: true }),
      `${app(EVENTS_URL)}?watch=${secret.id}`,
    );
    await expect.poll(() => openStreams(outsider.page)).toBe(2);

    const hidden = await a.api.createStory(secret.id, { name: uniq('secret') });
    await expect.poll(async () => (await storyCreated(aTab, 'stream', hidden.id)).length).toBe(1);
    // Events are dispatched in order: once C has this later one, the earlier one was decided.
    const marker = await c.api.createStory(own.id);
    await expect
      .poll(async () =>
        (await storyCreated(outsider.page, 'stream', marker.id)).map((seen) => seen.source).sort(),
      )
      .toEqual([0, 1]);

    const seen = await received(outsider.page);
    expect(seen.filter((s) => s.projectId === secret.id)).toEqual([]);
    expect(seen.filter((s) => s.raw.includes(hidden.name))).toEqual([]);
    await outsider.context.close();
  });
});
