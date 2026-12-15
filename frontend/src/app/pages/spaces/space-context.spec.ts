// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../core/events/testing';
import { RESET_EVENT } from '../../core/events/wire';
import { DocSpace } from '../../model/doc-space';
import { SpaceContext } from './space-context';
import { docSpace, signedIn, spaceMember } from './testing';

describe('SpaceContext', () => {
  let context: SpaceContext;
  let http: HttpTestingController;
  let events: FakeEvents;
  const me = signal(signedIn());

  const flushList = (spaces: DocSpace[]) => {
    http.expectOne('/api/v1/doc-spaces').flush(spaces);
    TestBed.tick();
  };

  beforeEach(() => {
    me.set(signedIn());
    events = new FakeEvents();
    TestBed.configureTestingModule({
      providers: [
        SpaceContext,
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeEvents(events),
        { provide: Auth, useValue: { me } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    context = TestBed.inject(SpaceContext);
  });

  afterEach(() => http.verify());

  it('opens the space of a key, or of an id from an old link', () => {
    context.open('HB');
    expect(context.state()).toBe('loading');
    flushList([docSpace({ id: 4, key: 'OPS' }), docSpace()]);
    expect(context.state()).toBe('ready');
    expect(context.space()?.key).toBe('HB');

    context.open('4');
    flushList([docSpace({ id: 4, key: 'OPS' }), docSpace()]);
    expect(context.space()?.key).toBe('OPS');
  });

  it('reports a space the user cannot see as missing, and a failed load', () => {
    context.open('NOPE');
    flushList([docSpace()]);
    expect(context.state()).toBe('missing');

    context.open('HB');
    http.expectOne('/api/v1/doc-spaces').flush(null, { status: 500, statusText: 'Error' });
    expect(context.state()).toBe('failed');
  });

  it('derives the rights from the role, an administrator manages every space', () => {
    context.open('HB');
    flushList([docSpace({ role: 'READER' })]);
    expect(context.canWrite()).toBe(false);
    expect(context.canManage()).toBe(false);

    context.update(docSpace({ role: 'WRITER' }));
    expect(context.canWrite()).toBe(true);
    expect(context.canManage()).toBe(false);

    me.set(signedIn({ admin: true }));
    context.update(docSpace({ role: null }));
    expect(context.canManage()).toBe(true);
    expect(context.canWrite()).toBe(true);
  });

  it('follows renames and deletion', () => {
    context.open('HB');
    flushList([docSpace({ role: 'MANAGER' })]);

    events.emit(
      kanopEvent('docSpace.updated', {
        spaceId: 3,
        id: 3,
        item: docSpace({ name: 'Guide', role: null }),
      }),
    );
    TestBed.tick();
    expect(context.space()?.name).toBe('Guide');
    expect(context.space()?.role).toBe('MANAGER');

    events.emit(kanopEvent('docSpace.deleted', { spaceId: 3, id: 3 }));
    TestBed.tick();
    expect(context.state()).toBe('missing');
    expect(context.space()).toBeNull();
  });

  it('takes a new role from the membership event, which names the user in its id', () => {
    context.open('HB');
    flushList([docSpace({ role: 'MANAGER' })]);

    // The id of a membership event is the user's: an id equal to the space's means nothing.
    events.emit(kanopEvent('docSpaceMembership.changed', { id: 3, spaceId: 4 }));
    events.emit(
      kanopEvent('docSpaceMembership.changed', {
        id: 1,
        spaceId: 3,
        item: docSpace({ role: 'READER' }),
      }),
    );
    expect(context.space()?.role).toBe('READER');
    expect(context.state()).toBe('ready');
  });

  it('reads the space again without leaving the docs after a reset or a removal', () => {
    context.open('HB');
    flushList([docSpace({ role: 'WRITER' })]);

    events.emit(kanopEvent(RESET_EVENT, { spaceId: 3 }));
    TestBed.tick();
    expect(context.state()).toBe('ready');
    flushList([docSpace({ role: 'WRITER', name: 'Guide' })]);
    expect(context.state()).toBe('ready');
    expect(context.space()?.name).toBe('Guide');

    // A failed read keeps the space shown.
    context.refresh();
    http.expectOne('/api/v1/doc-spaces').flush(null, { status: 500, statusText: 'Error' });
    expect(context.state()).toBe('ready');

    events.emit(kanopEvent('docSpaceMembership.changed', { id: 1, spaceId: 3 }));
    expect(context.state()).toBe('ready');
    flushList([]);
    expect(context.state()).toBe('missing');
  });

  it('names actors from the members, once per space', async () => {
    context.open('HB');
    flushList([docSpace()]);

    const first = firstValueFrom(context.actorName(7));
    http.expectOne('/api/v1/doc-spaces/3/members').flush([spaceMember(7, 'bob', 'WRITER')]);
    expect(await first).toBe('bob Doe');
    expect(await firstValueFrom(context.actorName(8))).toBeNull();
    expect(await firstValueFrom(context.actorName(1))).toBe('Alice Doe');
    expect(await firstValueFrom(context.actorName(null))).toBeNull();
  });
});
