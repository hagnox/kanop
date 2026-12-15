// SPDX-License-Identifier: AGPL-3.0-only
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DetailQuery } from './detail-query';

@Component({ template: '' })
class Page {}

describe('DetailQuery', () => {
  async function start(url: string) {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    return { router, query: TestBed.inject(DetailQuery) };
  }

  it('merges the changes of one tick into a single navigation', async () => {
    const { router, query } = await start('/?release=3&tab=notes&x=1');
    const navigate = vi.spyOn(router, 'navigate');
    query.update({ story: 7, tab: null });
    query.update({ release: null, tab: null });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][1]?.replaceUrl).toBe(true);
    expect(router.url).toBe('/?x=1&story=7');
  });

  it('navigates again for a later change', async () => {
    const { router, query } = await start('/');
    query.update({ story: 7 });
    await TestBed.inject(ApplicationRef).whenStable();
    query.update({ tab: 'comments' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(router.url).toBe('/?story=7&tab=comments');
  });

  it('adds a history entry when one change of the tick asks for it, keeping written values', async () => {
    const { router, query } = await start('/?release=3&tab=notes');
    const navigate = vi.spyOn(router, 'navigate');
    query.update({ story: 7, tab: 'comments' }, true);
    query.update({ release: null, tab: null });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(navigate.mock.calls[0][1]?.replaceUrl).toBe(false);
    expect(router.url).toBe('/?tab=comments&story=7');
  });

  it('removes an item opened and closed in the same batch', async () => {
    const { router, query } = await start('/');
    const navigate = vi.spyOn(router, 'navigate');
    query.update({ story: 7, tab: 'comments' }, true);
    query.update({ story: null, tab: null }, true);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(navigate).not.toHaveBeenCalled();
    expect(router.url).toBe('/');
  });

  it('runs a change made during a navigation after it, against the URL it left', async () => {
    const { router, query } = await start('/');
    const navigate = vi.spyOn(router, 'navigate');
    query.update({ story: 7 }, true);
    await Promise.resolve();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(router.url).toBe('/');
    expect(query.value('story')).toBe('7');

    query.update({ story: null }, true);
    expect(query.value('story')).toBeNull();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(router.url).toBe('/');
    expect(query.value('story')).toBeNull();
  });

  it('does not navigate when the URL already says it', async () => {
    const { router, query } = await start('/?story=7');
    const navigate = vi.spyOn(router, 'navigate');
    query.update({ story: 7, tab: null }, true);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(navigate).not.toHaveBeenCalled();
  });
});
