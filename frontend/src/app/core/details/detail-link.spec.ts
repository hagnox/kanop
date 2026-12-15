// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { Subject, of } from 'rxjs';
import { DetailLink, linkDetail } from './detail-link';

const TABS = ['details', 'comments'] as const;

@Component({ template: '' })
class Host {
  readonly selected = signal<number | null>(null);
  readonly tab = signal<(typeof TABS)[number]>('details');
  readonly link: DetailLink = linkDetail('story', {
    notFound: 'STORY_NOT_FOUND',
    tabs: TABS,
    tab: this.tab,
  });
}

@Component({ template: '' })
class BoundHost extends Host {
  constructor() {
    super();
    this.link.bind(this.selected);
  }
}

/** A page whose selection is set before it is bound. */
@Component({ template: '' })
class PresetHost extends Host {
  constructor() {
    super();
    this.selected.set(9);
    this.link.bind(this.selected);
  }
}

describe('linkDetail', () => {
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  async function start(url: string, host: typeof Host = BoundHost, preloadLangs = true) {
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { STORY_NOT_FOUND: 'Story not found.', UNKNOWN: 'Error' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs,
        }),
      ],
      providers: [
        provideRouter([{ path: '', component: host }]),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const fixture = TestBed.createComponent(host);
    await fixture.whenStable();
    const navigate = vi.spyOn(router, 'navigate');
    const settle = () => fixture.whenStable();
    return { router, host: fixture.componentInstance, navigate, settle };
  }

  it('opens the linked item on its tab and leaves the link as it is', async () => {
    const { router, host, navigate } = await start('/?story=4&tab=comments');
    expect(host.link.id()).toBe(4);
    expect(host.selected()).toBe(4);
    expect(host.tab()).toBe('comments');
    expect(router.url).toBe('/?story=4&tab=comments');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('adds a history entry to open and close an item, and replaces it for a tab', async () => {
    const { router, host, navigate, settle } = await start('/?x=1');

    host.selected.set(7);
    await settle();
    expect(router.url).toBe('/?x=1&story=7');
    host.tab.set('comments');
    await settle();
    expect(router.url).toBe('/?x=1&story=7&tab=comments');
    host.tab.set('details');
    await settle();
    expect(router.url).toBe('/?x=1&story=7');
    host.selected.set(null);
    await settle();
    expect(router.url).toBe('/?x=1');

    expect(navigate.mock.calls.map(([, extras]) => extras?.replaceUrl)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('opens the next item on the current tab', async () => {
    const { router, host, settle } = await start('/?story=4&tab=comments');
    host.selected.set(5);
    await settle();
    expect(router.url).toBe('/?story=5&tab=comments');
  });

  it('follows the URL when it changes: Back closes the item, Forward reopens it', async () => {
    const { router, host, navigate, settle } = await start('/?story=4');
    await router.navigateByUrl('/');
    await settle();
    expect(host.selected()).toBeNull();
    await router.navigateByUrl('/?story=4&tab=comments');
    await settle();
    expect(host.selected()).toBe(4);
    expect(host.tab()).toBe('comments');
    await router.navigateByUrl('/?story=4');
    await settle();
    expect(host.tab()).toBe('details');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('never writes on its first run: the URL wins over a selection set before binding', async () => {
    const { router, host, navigate, settle } = await start('/?story=4', PresetHost);
    expect(host.selected()).toBe(4);
    expect(router.url).toBe('/?story=4');
    await router.navigateByUrl('/');
    await settle();
    expect(host.selected()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('translates the notice of a link checked before the translations are loaded', async () => {
    const { router } = await start('/?story=abc', BoundHost, false);
    expect(notify).toHaveBeenCalledWith('Story not found.', { appearance: 'negative' });
    expect(router.url).toBe('/');
  });

  it('reports a malformed id and drops it in place', async () => {
    const { router, host } = await start('/?story=abc&tab=comments&x=1');
    expect(host.link.id()).toBeNull();
    expect(host.selected()).toBeNull();
    expect(notify).toHaveBeenCalledWith('Story not found.', { appearance: 'negative' });
    expect(router.url).toBe('/?x=1');
  });

  it.each(['0', '05', '-3', '4.0', '1e3', ' 7', '1234567890123456'])(
    'only takes plain positive ids, not %j',
    async (value) => {
      const { router, host } = await start('/?story=' + encodeURIComponent(value));
      expect(host.link.id()).toBeNull();
      expect(notify).toHaveBeenCalledTimes(1);
      expect(router.url).toBe('/');
    },
  );

  describe('without binding', () => {
    it('does not navigate to close or drop an item that is not in the URL', async () => {
      const { host, navigate, settle } = await start('/?x=1', Host);
      host.link.close();
      host.link.drop();
      await settle();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('does not write the tab of an item that is not in the URL', async () => {
      const { router, host, settle } = await start('/', Host);
      host.tab.set('comments');
      await settle();
      expect(router.url).toBe('/');
      host.link.open(3);
      await settle();
      expect(router.url).toBe('/?story=3&tab=comments');
    });

    it('gives a refused item the not-found notice, then drops it in place', async () => {
      const { router, host, navigate, settle } = await start('/?story=9&tab=comments', Host);
      host.link.fail(new HttpErrorResponse({ status: 403, error: { code: 'FORBIDDEN' } }));
      await settle();
      expect(notify).toHaveBeenCalledWith('Story not found.', { appearance: 'negative' });
      expect(router.url).toBe('/');
      expect(navigate.mock.calls[0][1]?.replaceUrl).toBe(true);
    });

    it('reports every missing item alike, and other failures with their own code', async () => {
      const { host } = await start('/?story=9', Host);
      host.link.fail(new HttpErrorResponse({ status: 404, error: { code: 'TASK_NOT_FOUND' } }));
      host.link.fail(new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
      host.link.fail(new HttpErrorResponse({ status: 500, error: { code: 'INTERNAL' } }));
      expect(notify.mock.calls.map(([message]) => message)).toEqual([
        'Story not found.',
        'Story not found.',
        'Error',
      ]);
    });

    it('hands a read item over while the URL names it', async () => {
      const { host, settle } = await start('/?story=4', Host);
      const found = vi.fn();
      host.link.resolve(4, of({ id: 4 }), found);
      await settle();
      expect(found).toHaveBeenCalledWith({ id: 4 });
    });

    it('ignores a late answer or error once the URL names another item', async () => {
      const { router, host, settle } = await start('/?story=4', Host);
      const found = vi.fn();
      const late = new Subject<{ id: number }>();
      host.link.resolve(4, late, found);
      host.link.open(5);
      late.error(new HttpErrorResponse({ status: 404, error: { code: 'STORY_NOT_FOUND' } }));
      await settle();
      expect(router.url).toBe('/?story=5');

      const stale = new Subject<{ id: number }>();
      host.link.resolve(5, stale, found);
      await router.navigateByUrl('/?story=6');
      stale.next({ id: 5 });
      stale.error(new HttpErrorResponse({ status: 404, error: { code: 'STORY_NOT_FOUND' } }));
      await settle();
      expect(found).not.toHaveBeenCalled();
      expect(notify).not.toHaveBeenCalled();
      expect(router.url).toBe('/?story=6');
    });

    it('cancels the previous read of the link', async () => {
      const { host } = await start('/?story=4', Host);
      const found = vi.fn();
      const first = new Subject<{ id: number }>();
      host.link.resolve(4, first, found);
      host.link.resolve(4, of({ id: 40 }), found);
      first.next({ id: 4 });
      expect(found.mock.calls).toEqual([[{ id: 40 }]]);
      expect(first.observed).toBe(false);
    });
  });
});
