// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { KanopEvent } from '../../model/event';
import { DragSession } from '../drag/drag-session';
import { LiveFeed, liveFeed } from './live-feed';
import { FakeEvents, kanopEvent, provideFakeEvents } from './testing';

@Component({ template: '' })
class Screen {
  readonly projectId = signal<number | null>(5);
  readonly applied: KanopEvent[] = [];
  readonly resets = vi.fn();
  readonly live: LiveFeed = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.applied.push(event),
    reset: this.resets,
  });
}

describe('liveFeed', () => {
  let events: FakeEvents;
  let fixture: ComponentFixture<Screen>;
  let screen: Screen;

  const change = (id: number, projectId = 5) =>
    kanopEvent('story.updated', { projectId, entity: 'story', id, item: { id } });
  const applied = () => screen.applied.map((event) => event.id);

  beforeEach(async () => {
    events = new FakeEvents();
    TestBed.configureTestingModule({ providers: [provideFakeEvents(events)] });
    fixture = TestBed.createComponent(Screen);
    screen = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('applies the events of the shown project in order, and follows a project switch', async () => {
    events.emit(change(1));
    events.emit(change(2, 6));
    events.emit(change(3));
    expect(applied()).toEqual([1, 3]);
    screen.projectId.set(6);
    TestBed.tick();
    events.emit(change(4, 6));
    events.emit(change(5));
    expect(applied()).toEqual([1, 3, 4]);
  });

  it('reads everything again on reset', () => {
    events.emit(kanopEvent('reset'));
    expect(screen.resets).toHaveBeenCalledOnce();
    expect(screen.applied).toEqual([]);
  });

  it('holds the events while a read runs and applies them on top of its answer', () => {
    const read = new Subject<string>();
    const order: string[] = [];
    screen.live.during(read).subscribe((answer) => order.push(answer));
    events.emit(change(1));
    events.emit(change(2));
    expect(applied()).toEqual([]);
    read.next('lists');
    read.complete();
    expect(order).toEqual(['lists']);
    expect(applied()).toEqual([1, 2]);
  });

  it('keeps holding until the last of overlapping reads ends, also on error or cancel', () => {
    const first = new Subject<void>();
    const second = new Subject<void>();
    screen.live.during(first).subscribe({ error: () => undefined });
    const cancelled = screen.live.during(second).subscribe();
    events.emit(change(1));
    first.error(new Error('offline'));
    expect(applied()).toEqual([]);
    cancelled.unsubscribe();
    expect(applied()).toEqual([1]);
  });

  it('holds the events during a drag and applies them, in order, after the drop', () => {
    const drag = TestBed.inject(DragSession);
    events.emit(change(1));
    drag.start();
    TestBed.tick();
    events.emit(change(2));
    events.emit(change(3));
    expect(applied()).toEqual([1]);
    drag.stop();
    events.emit(change(4));
    expect(applied()).toEqual([1]);
    TestBed.tick();
    expect(applied()).toEqual([1, 2, 3, 4]);
  });

  it('lands the answer of a read after the drop, then the events received meanwhile', () => {
    const drag = TestBed.inject(DragSession);
    const read = new Subject<string>();
    const answers: string[] = [];
    screen.live.during(read).subscribe((answer) => {
      answers.push(answer);
      screen.applied.push(kanopEvent('answer'));
    });
    drag.start();
    TestBed.tick();
    read.next('lists');
    read.complete();
    events.emit(change(1));
    expect(answers).toEqual([]);
    expect(applied()).toEqual([]);
    drag.stop();
    TestBed.tick();
    expect(answers).toEqual(['lists']);
    expect(screen.applied.map((event) => event.type)).toEqual(['answer', 'story.updated']);
  });

  it('replaces held events by one reset when a reset is among them', () => {
    const read = new Subject<void>();
    screen.live.during(read).subscribe();
    events.emit(change(1));
    events.emit(kanopEvent('reset'));
    events.emit(change(2));
    read.complete();
    expect(screen.resets).toHaveBeenCalledOnce();
    expect(screen.applied).toEqual([]);
  });

  it('reloads once after the drop for a reset received during a drag', () => {
    const drag = TestBed.inject(DragSession);
    const reload = new Subject<void>();
    screen.resets.mockImplementation(() => screen.live.during(reload).subscribe());
    drag.start();
    TestBed.tick();
    events.emit(change(1));
    events.emit(kanopEvent('reset'));
    events.emit(change(2));
    expect(screen.resets).not.toHaveBeenCalled();
    expect(applied()).toEqual([]);
    drag.stop();
    TestBed.tick();
    expect(screen.resets).toHaveBeenCalledOnce();
    // What came before the reset is replaced by the reload; what came after waits for it.
    expect(applied()).toEqual([1]);
    reload.complete();
    expect(applied()).toEqual([1, 2]);
  });

  it('lets the newest of two overlapping reads of a kind win, the older answer never lands', () => {
    const readLists = screen.live.latest();
    const older = new Subject<string>();
    const newer = new Subject<string>();
    const answers: string[] = [];
    readLists(older).subscribe((answer) => answers.push(answer));
    readLists(newer).subscribe((answer) => answers.push(answer));
    events.emit(change(1));
    newer.next('newer');
    newer.complete();
    older.next('older');
    older.complete();
    expect(answers).toEqual(['newer']);
    expect(older.observed).toBe(false);
    expect(applied()).toEqual([1]);
  });

  it('keeps reads of other kinds running', () => {
    const readLists = screen.live.latest();
    const readOrder = screen.live.latest();
    const answers: string[] = [];
    const lists = new Subject<string>();
    readLists(lists).subscribe((answer) => answers.push(answer));
    readOrder(of('order')).subscribe((answer) => answers.push(answer));
    lists.next('lists');
    expect(answers).toEqual(['order', 'lists']);
  });

  describe('latestWrite', () => {
    let readLists: ReturnType<LiveFeed['latest']>;
    let rereads: ReturnType<typeof vi.fn<() => void>>;
    let writeRank: ReturnType<LiveFeed['latestWrite']>;
    const applied: string[] = [];

    beforeEach(() => {
      applied.length = 0;
      readLists = screen.live.latest();
      rereads = vi.fn<() => void>();
      writeRank = screen.live.latestWrite(readLists, rereads);
    });

    const rank = (write: Subject<string>) =>
      writeRank(write, (answer) => applied.push(answer)).subscribe();

    it('applies the answer of a write no read ran alongside', () => {
      readLists(of('lists')).subscribe();
      const write = new Subject<string>();
      rank(write);
      write.next('ordered');
      expect(applied).toEqual(['ordered']);
      expect(rereads).not.toHaveBeenCalled();
    });

    it('reads again instead when a read was running at send time or started since', () => {
      const running = new Subject<string>();
      readLists(running).subscribe();
      const first = new Subject<string>();
      rank(first);
      running.next('lists');
      running.complete();
      first.next('ordered');
      first.complete();
      expect(applied).toEqual([]);
      expect(rereads).toHaveBeenCalledOnce();

      const second = new Subject<string>();
      rank(second);
      readLists(new Subject<string>()).subscribe();
      second.next('ordered');
      expect(applied).toEqual([]);
      expect(rereads).toHaveBeenCalledTimes(2);
    });

    it('applies only the answer of the latest write of the kind, and never cancels a write', () => {
      const first = new Subject<string>();
      const second = new Subject<string>();
      rank(first);
      rank(second);
      second.next('second');
      first.next('first');
      expect(applied).toEqual(['second']);
      expect(first.observed).toBe(true);
      expect(rereads).not.toHaveBeenCalled();
    });

    it('holds the events while a write runs, like any read', () => {
      const write = new Subject<string>();
      rank(write);
      events.emit(change(1));
      expect(screen.applied).toEqual([]);
      write.next('ordered');
      write.complete();
      expect(screen.applied.map((event) => event.id)).toEqual([1]);
    });
  });

  it('neither applies nor reloads once the screen is gone, even when a read ends later', () => {
    const read = new Subject<void>();
    screen.live.during(read).subscribe();
    events.emit(change(1));
    events.emit(kanopEvent('reset'));
    fixture.destroy();
    read.complete();
    expect(screen.applied).toEqual([]);
    expect(screen.resets).not.toHaveBeenCalled();
  });
});
