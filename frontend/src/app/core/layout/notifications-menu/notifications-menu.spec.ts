// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../events/testing';
import { userActivity } from '../../notifications/testing';
import { mountPortals, settlePortals } from '../../testing-root';
import { NotificationsMenu } from './notifications-menu';

@Component({ template: '' })
class Blank {}

describe('NotificationsMenu', () => {
  let fixture: ComponentFixture<NotificationsMenu>;
  let http: HttpTestingController;
  let events: FakeEvents;
  /** The bell lives in the fixture, the panel in the Taiga portal. */
  const el = (testId: string) => {
    const selector = `[data-testid="${testId}"]`;
    return (
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector) ??
      document.querySelector<HTMLElement>(selector)
    );
  };

  beforeEach(async () => {
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        NotificationsMenu,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificationsMenu);
    await fixture.whenStable();
    mountPortals();
  });

  afterEach(() => http.verify());

  async function flushCount(count: number): Promise<void> {
    http.expectOne('/api/v1/me/activities/unread-count').flush({ count });
    await fixture.whenStable();
  }

  async function open(): Promise<void> {
    el('kn-shell-notifications-button')!.click();
    await settlePortals();
  }

  it('shows the unread count on the bell, capped at 99+', async () => {
    await flushCount(3);
    expect(el('kn-shell-notifications-count')?.textContent?.trim()).toBe('3');
    expect(el('kn-shell-notifications-button')?.getAttribute('aria-label')).toBe(
      'shell.notificationsUnread',
    );
    fixture.componentInstance['unread'].set(250);
    await fixture.whenStable();
    expect(el('kn-shell-notifications-count')?.textContent?.trim()).toBe('99+');
  });

  it('shows no badge without unread activity', async () => {
    await flushCount(0);
    expect(el('kn-shell-notifications-count')).toBeNull();
    expect(el('kn-shell-notifications-button')?.getAttribute('aria-label')).toBe(
      'shell.notifications',
    );
  });

  it('lists the activities grouped by project on open, then marks them read', async () => {
    await flushCount(2);
    await open();
    http
      .expectOne('/api/v1/me/activities')
      .flush([
        userActivity({ id: 3, code: 'STATE', newValue: 'DONE', unread: true }),
        userActivity({ id: 2, projectId: 6, projectName: 'Other', storyId: 61 }),
        userActivity({ id: 1 }),
      ]);
    await settlePortals();
    const read = http.expectOne('/api/v1/me/activities/read');
    expect(read.request.method).toBe('POST');
    read.flush(null);
    await settlePortals();

    expect(el('kn-shell-notifications-project-5')?.textContent?.trim()).toBe('Kanop');
    expect(el('kn-shell-notifications-project-6')?.textContent?.trim()).toBe('Other');
    const groups = document.querySelectorAll('[data-testid="kn-shell-notifications-panel"] .group');
    expect(groups[0].querySelectorAll('.item')).toHaveLength(2);
    expect(el('kn-shell-notification-3')?.classList).toContain('unread');
    expect(el('kn-shell-notification-3')?.textContent).toContain('notifications.state');
    expect(el('kn-shell-notification-1')?.classList).not.toContain('unread');
    expect(el('kn-shell-notification-3-link')?.getAttribute('href')).toBe(
      '/projects/KAN/backlog?story=40',
    );
    expect(el('kn-shell-notifications-count')).toBeNull();
  });

  it('closes the list when a story link is followed', async () => {
    await flushCount(0);
    await open();
    http.expectOne('/api/v1/me/activities').flush([userActivity()]);
    await settlePortals();
    http.expectOne('/api/v1/me/activities/read').flush(null);
    el('kn-shell-notification-1-link')!.click();
    await settlePortals();
    expect(el('kn-shell-notifications-panel')).toBeNull();
    await vi.waitFor(() =>
      http.expectOne('/api/v1/me/activities/unread-count').flush({ count: 0 }),
    );
  });

  it('says so when there is nothing to show', async () => {
    await flushCount(0);
    await open();
    http.expectOne('/api/v1/me/activities').flush([]);
    await settlePortals();
    http.expectOne('/api/v1/me/activities/read').flush(null);
    expect(el('kn-shell-notifications-empty')).toBeTruthy();
  });

  it('offers a retry when the list cannot be loaded, without marking anything read', async () => {
    await flushCount(1);
    await open();
    http
      .expectOne('/api/v1/me/activities')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settlePortals();
    expect(el('kn-shell-notifications-error')).toBeTruthy();
    expect(el('kn-shell-notifications-count')?.textContent?.trim()).toBe('1');
    el('kn-shell-notifications-retry-button')!.click();
    http.expectOne('/api/v1/me/activities').flush([]);
    await settlePortals();
    http.expectOne('/api/v1/me/activities/read').flush(null);
  });

  it('refreshes the count when the page changes', async () => {
    await flushCount(0);
    await TestBed.inject(Router).navigateByUrl('/projects/1/backlog');
    await flushCount(4);
    await TestBed.inject(Router).navigateByUrl('/projects/1/backlog?story=3');
    http.expectNone('/api/v1/me/activities/unread-count');
    expect(el('kn-shell-notifications-count')?.textContent?.trim()).toBe('4');
  });

  it('refreshes the count when the server announces unread activities', async () => {
    await flushCount(0);
    events.emit(kanopEvent('activity.unread'));
    await flushCount(2);
    expect(el('kn-shell-notifications-count')?.textContent?.trim()).toBe('2');
  });

  it('refreshes the count after a reset of the stream (missed events)', async () => {
    await flushCount(0);
    events.emit(kanopEvent('reset'));
    await flushCount(5);
    expect(el('kn-shell-notifications-count')?.textContent?.trim()).toBe('5');
    events.emit(kanopEvent('story.updated', { projectId: 1, id: 3 }));
    http.expectNone('/api/v1/me/activities/unread-count');
  });
});
