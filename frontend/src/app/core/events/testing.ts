// SPDX-License-Identifier: AGPL-3.0-only
import { EnvironmentInjector, Provider, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, filter } from 'rxjs';
import { vi } from 'vitest';
import { KanopEvent, UserEventType } from '../../model/event';
import { ClientId } from './client-id';
import { Events } from './events';
import { RESET_EVENT, forProject, forSpace } from './wire';

type Listener = (event: MessageEvent<string>) => void;

/** `EventSource` double: the spec opens, fails and feeds it by hand. */
export class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;

  readyState = FakeEventSource.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: Listener | null = null;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, Listener[]>();

  constructor(
    readonly url: string,
    readonly init?: EventSourceInit,
  ) {
    FakeEventSource.instances.push(this);
  }

  static open(): FakeEventSource[] {
    return FakeEventSource.instances.filter(
      (source) => source.readyState !== FakeEventSource.CLOSED,
    );
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close(): void {
    this.readyState = FakeEventSource.CLOSED;
  }

  connect(): void {
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
  }

  fail(): void {
    this.onerror?.();
  }

  /** A server message; unnamed events go to `onmessage`, as in the browser. */
  emit(type: string, data: object | string, id = ''): void {
    const message = new MessageEvent<string>(type, {
      data: typeof data === 'string' ? data : JSON.stringify(data),
      lastEventId: id,
    });
    if (type === 'message') {
      this.onmessage?.(message);
      return;
    }
    for (const listener of this.listeners.get(type) ?? []) {
      listener(message);
    }
  }
}

/** `BroadcastChannel` double: delivers a clone to the other open channels of the name, later. */
export class FakeBroadcastChannel {
  static instances: FakeBroadcastChannel[] = [];
  onmessage: ((message: MessageEvent) => void) | null = null;
  closed = false;

  constructor(readonly name: string) {
    FakeBroadcastChannel.instances.push(this);
  }

  postMessage(data: unknown): void {
    const copy = structuredClone(data);
    for (const channel of FakeBroadcastChannel.instances) {
      if (channel !== this && channel.name === this.name && !channel.closed) {
        setTimeout(() => {
          if (!channel.closed) {
            channel.onmessage?.(new MessageEvent('message', { data: copy }));
          }
        });
      }
    }
  }

  close(): void {
    this.closed = true;
  }
}

interface LockWaiter {
  callback: () => unknown;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

/** Exclusive Web Locks of one origin, granted in request order, asynchronously. */
export class FakeLockManager {
  private readonly held = new Set<string>();
  private readonly queues = new Map<string, LockWaiter[]>();

  request(
    name: string,
    options: { signal?: AbortSignal },
    callback: () => unknown,
  ): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const waiter: LockWaiter = { callback, resolve, reject };
      const queue = this.queues.get(name) ?? [];
      queue.push(waiter);
      this.queues.set(name, queue);
      options.signal?.addEventListener('abort', () => {
        const index = queue.indexOf(waiter);
        if (index >= 0) {
          queue.splice(index, 1);
          reject(new DOMException('Aborted', 'AbortError'));
        }
      });
      void Promise.resolve().then(() => this.grant(name));
    });
  }

  private grant(name: string): void {
    const waiter = this.held.has(name) ? undefined : this.queues.get(name)?.shift();
    if (!waiter) {
      return;
    }
    this.held.add(name);
    Promise.resolve(waiter.callback())
      .then(waiter.resolve, waiter.reject)
      .finally(() => {
        this.held.delete(name);
        this.grant(name);
      });
  }
}

/** Installs the doubles; `shared: false` removes Web Locks to test the per-tab fallback. */
export function installEventFakes({ shared = true }: { shared?: boolean } = {}): void {
  FakeEventSource.instances = [];
  FakeBroadcastChannel.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: shared ? new FakeLockManager() : undefined,
  });
}

export function uninstallEventFakes(): void {
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
}

export interface FakeTab {
  events: Events;
  clientId: ClientId;
  /** Closing the tab: the injector is destroyed, which drops the lock and the channel. */
  close(): void;
}

/** A browser tab: its own `Events` and client id, the HTTP backend of the TestBed. */
export function createTab(id: string): FakeTab {
  let current = id;
  const clientId = {
    value: () => current,
    renew: vi.fn(() => (current = `${id}-renewed`)),
  } as unknown as ClientId;
  const injector = createEnvironmentInjector(
    [Events, { provide: ClientId, useValue: clientId }],
    TestBed.inject(EnvironmentInjector),
  );
  let closed = false;
  const close = () => {
    if (!closed) {
      closed = true;
      injector.destroy();
    }
  };
  return { events: injector.get(Events), clientId, close };
}

/** Stand-in for {@link Events} in component specs: `emit` delivers an event to the screens. */
export class FakeEvents {
  private readonly incoming = new Subject<KanopEvent>();

  emit(event: KanopEvent): void {
    this.incoming.next(event);
  }

  on(projectId: number, entity?: string): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => forProject(event, projectId, entity)));
  }

  onSpace(spaceId: number, entity?: string): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => forSpace(event, spaceId, entity)));
  }

  onReset(): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => event.type === RESET_EVENT));
  }

  onUser(type: UserEventType): Observable<KanopEvent> {
    return this.incoming.pipe(filter((event) => event.type === type));
  }
}

export function provideFakeEvents(events = new FakeEvents()): Provider {
  return { provide: Events, useValue: events };
}

/** An event of the wire format: `type` is `<entity>.<change>`, `reset` or a user event. */
export function kanopEvent<T>(type: string, fields: Partial<KanopEvent<T>> = {}): KanopEvent<T> {
  const [entity, change] = type.includes('.') ? type.split('.') : [null, null];
  return {
    type,
    projectId: null,
    entity,
    id: null,
    change,
    actorId: null,
    originClientId: null,
    item: null,
    ...fields,
  };
}
