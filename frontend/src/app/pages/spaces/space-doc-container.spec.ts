// SPDX-License-Identifier: AGPL-3.0-only
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DocTarget } from '../../core/docs/doc-target';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../core/events/testing';
import { DocSpace } from '../../model/doc-space';
import { KanopEvent } from '../../model/event';
import { SpaceContext } from './space-context';
import { SpaceDocContainer } from './space-doc-container';
import { docSpace } from './testing';

describe('SpaceDocContainer', () => {
  let container: SpaceDocContainer;
  let events: FakeEvents;
  const space = signal<DocSpace | null>(null);

  beforeEach(() => {
    space.set(null);
    events = new FakeEvents();
    TestBed.configureTestingModule({
      providers: [
        SpaceDocContainer,
        provideFakeEvents(events),
        {
          provide: SpaceContext,
          useValue: { space, canWrite: computed(() => space()?.role === 'WRITER') },
        },
      ],
    });
    container = TestBed.inject(SpaceDocContainer);
  });

  it('points the docs at the open space', () => {
    expect(container.target()).toBeNull();
    expect(container.home()).toBeNull();

    space.set(docSpace({ role: 'WRITER' }));
    expect(container.target()).toEqual({ space: 3 });
    expect(container.home()).toEqual(['/spaces', 'HB']);
    expect(container.key()).toBe('HB');
    expect(container.heading()).toBe('Handbook');
    expect(container.canWrite()).toBe(true);
    expect(container.canComment()).toBe(true);
    expect(container.codeLinks()).toBe(false);
  });

  it('hands the space events over with the space target', () => {
    space.set(docSpace());
    const received: [KanopEvent, DocTarget][] = [];
    TestBed.runInInjectionContext(() =>
      container.onEvents('docPage', (event, target) => received.push([event, target])),
    );
    TestBed.tick();
    events.emit(kanopEvent('docPage.created', { spaceId: 3 }));
    events.emit(kanopEvent('docPage.created', { spaceId: 4 }));
    events.emit(kanopEvent('docPage.created', { projectId: 3 }));
    expect(received.map(([, target]) => target)).toEqual([{ space: 3 }]);
  });
});
