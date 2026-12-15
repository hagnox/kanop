// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { Followers } from '../../../model/follower';
import { StoryFollow } from './story-follow';

const base = '/api/v1/projects/5/stories/10';
const ada = { id: 3, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' };
const none: Followers = { count: 0, following: false, followers: [] };
const mine: Followers = { count: 1, following: true, followers: [ada] };

describe('StoryFollow', () => {
  let fixture: ComponentFixture<StoryFollow>;
  let http: HttpTestingController;
  const notify = vi.fn(() => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        StoryFollow,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              followers: {
                following: 'Following',
                notFollowing: 'Not following',
                countOne: '1 follower',
                countOther: '{{count}} followers',
                none: 'No followers yet',
                list: 'Followed by {{names}}',
                you: 'you',
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set({ id: 3, username: 'ada' } as never);
  });

  afterEach(() => http.verify());

  async function render(followers: Followers, writable = true): Promise<void> {
    fixture = TestBed.createComponent(StoryFollow);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    fixture.componentRef.setInput('writable', writable);
    await fixture.whenStable();
    http.expectOne(`${base}/followers`).flush(followers);
    await fixture.whenStable();
  }

  it('follows the story, then unfollows it, with a notification each time', async () => {
    await render(none);
    const button = el('kn-story-follow-button')!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('followers.follow');
    expect(el('kn-story-follow-count')?.textContent?.trim()).toBe('0');

    button.click();
    const follow = http.expectOne(`${base}/follow`);
    expect(follow.request.method).toBe('PUT');
    follow.flush(mine);
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(el('kn-story-follow-count')?.textContent?.trim()).toBe('1');
    expect(notify).toHaveBeenLastCalledWith('followers.followed', { appearance: 'positive' });
    expect(el('kn-story-follow-summary')?.textContent).toContain('Following · 1 follower');

    button.click();
    const unfollow = http.expectOne(`${base}/follow`);
    expect(unfollow.request.method).toBe('DELETE');
    unfollow.flush(none);
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(notify).toHaveBeenLastCalledWith('followers.unfollowed', { appearance: 'positive' });
  });

  it('ignores clicks while a toggle is pending and keeps the state on failure', async () => {
    await render(none);
    const button = el('kn-story-follow-button')!;
    button.click();
    button.click();
    http
      .expectOne(`${base}/follow`)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
  });

  it('shows a focusable read-only count labelled with the count and names', async () => {
    const grace = { id: 4, username: 'grace', firstName: 'Grace', lastName: 'Hopper' };
    await render({ count: 2, following: true, followers: [ada, grace] }, false);
    expect(el('kn-story-follow-button')).toBeNull();
    const readonly = el('kn-story-follow-readonly')!;
    expect(readonly.getAttribute('tabindex')).toBe('0');
    expect(el('kn-story-follow-count')?.textContent?.trim()).toBe('2');
    const summary = el('kn-story-follow-summary')!;
    expect(readonly.getAttribute('aria-labelledby')).toBe(summary.id);
    expect(summary.textContent?.trim()).toBe('2 followers. Followed by you, Grace Hopper');
  });

  it('describes the toggle with its state, count and names', async () => {
    await render({ count: 1, following: false, followers: [{ ...ada, id: 8 }] });
    const button = el('kn-story-follow-button')!;
    const summary = el('kn-story-follow-summary')!;
    expect(button.getAttribute('aria-describedby')).toBe(summary.id);
    expect(summary.textContent?.trim()).toBe(
      'Not following · 1 follower. Followed by Ada Lovelace',
    );
  });

  it('re-reads the followers on demand', async () => {
    await render(none);
    fixture.componentInstance.reload();
    http.expectOne(`${base}/followers`).flush(mine);
    await fixture.whenStable();
    expect(el('kn-story-follow-button')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('stays hidden when the followers cannot be read', async () => {
    fixture = TestBed.createComponent(StoryFollow);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    await fixture.whenStable();
    http.expectOne(`${base}/followers`).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el('kn-story-follow-count')).toBeNull();
  });
});
