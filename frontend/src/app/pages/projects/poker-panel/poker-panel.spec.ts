// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Story } from '../../../model/backlog';
import { PokerVote } from '../../../model/poker';
import { Project, ProjectRole, UserSummary } from '../../../model/project';
import { User } from '../../../model/user';
import { PokerPanel } from './poker-panel';

const list = '/api/v1/projects/5/poker-votes?storyId=10';
const user = (id: number, username: string): UserSummary => ({
  id,
  username,
  firstName: username,
  lastName: 'X',
  photoUrl: null,
});
const DEV1 = user(2, 'dev1');
const DEV2 = user(3, 'dev2');

const project = (myRoles: ProjectRole[]): Project => ({
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: '2026-01-15',
  endDate: null,
  privateProject: true,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles,
  owned: false,
  team: { id: 1, name: 'Team' },
  apps: [{ id: 'planning-poker', active: true }],
});

const story = { id: 10, uid: 4, name: 'Login', state: 'ACCEPTED' } as Story;

function vote(overrides: Partial<PokerVote> = {}): PokerVote {
  return {
    id: 7,
    projectId: 5,
    storyId: 10,
    storyUid: 4,
    storyName: 'Login',
    state: 'OPEN',
    scale: 'FIBONACCI',
    cards: ['0', '1', '2', '3', '5', '8', '?'],
    voters: [DEV1, DEV2],
    round: 1,
    roundState: 'VOTING',
    rounds: [{ number: 1, state: 'VOTING', revealedAt: null, votes: [] }],
    myCard: null,
    estimate: null,
    openedBy: user(9, 'po'),
    openedAt: '2026-11-20T10:00:00Z',
    closedBy: null,
    closedAt: null,
    updatedAt: '2026-11-20T10:00:00Z',
    ...overrides,
  };
}

describe('PokerPanel', () => {
  let fixture: ComponentFixture<PokerPanel>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(roles: ProjectRole[], me: UserSummary, votes: PokerVote[]) {
    TestBed.inject(ProjectContext).project.set(project(roles));
    TestBed.inject(Auth).me.set({ id: me.id, username: me.username, admin: false } as User);
    fixture = TestBed.createComponent(PokerPanel);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('story', story);
    await fixture.whenStable();
    http.expectOne(list).flush(votes);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    events = new FakeEvents();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        PokerPanel,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeEvents(events),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lets the Product Owner open a vote, without a deck of their own', async () => {
    await render(['PRODUCT_OWNER'], user(9, 'po'), []);
    expect(query('kn-poker-empty')).toBeTruthy();
    query('kn-poker-open-button')!.click();
    const open = http.expectOne('/api/v1/projects/5/poker-votes?storyId=10');
    expect(open.request.method).toBe('POST');
    open.flush(vote());
    await fixture.whenStable();
    expect(query('kn-poker-round-state')?.dataset['roundState']).toBe('VOTING');
    expect(query('kn-poker-deck')).toBeNull();
    expect(query('kn-poker-reveal-button')).toBeTruthy();
  });

  it('shows a developer the deck, their own card and who voted, no other card', async () => {
    await render(['TEAM_MEMBER'], DEV1, [vote()]);
    expect(query('kn-poker-open-button')).toBeNull();
    expect(query('kn-poker-reveal-button')).toBeNull();
    query('kn-poker-card-5')!.click();
    const play = http.expectOne('/api/v1/projects/5/poker-votes/7/card');
    expect(play.request.body).toEqual({ card: '5' });
    play.flush(
      vote({
        myCard: '5',
        rounds: [
          {
            number: 1,
            state: 'VOTING',
            revealedAt: null,
            votes: [{ voter: DEV1, card: null, votedAt: '2026-11-20T10:01:00Z' }],
          },
        ],
      }),
    );
    await fixture.whenStable();
    expect(query('kn-poker-card-5')?.getAttribute('aria-pressed')).toBe('true');
    expect(query('kn-poker-seat-dev1-voted')).toBeTruthy();
    expect(query('kn-poker-seat-dev2-voted')).toBeNull();
    events.emit(
      kanopEvent('pokerVote.updated', {
        projectId: 5,
        id: 7,
        item: { voteId: 7, storyId: 10, state: 'OPEN', roundNumber: 1, roundState: 'VOTING' },
      }),
    );
    http.expectOne('/api/v1/projects/5/poker-votes/7').flush(
      vote({
        myCard: '5',
        rounds: [
          {
            number: 1,
            state: 'VOTING',
            revealedAt: null,
            votes: [
              { voter: DEV1, card: null, votedAt: '2026-11-20T10:01:00Z' },
              { voter: DEV2, card: null, votedAt: '2026-11-20T10:02:00Z' },
            ],
          },
        ],
      }),
    );
    await fixture.whenStable();
    expect(query('kn-poker-seat-dev2-voted')).toBeTruthy();
    expect(query('kn-poker-voted-count')?.textContent).toContain('poker.votedCount');
  });

  it('shows the cards once revealed and lets the facilitator set the most played value', async () => {
    const revealed = vote({
      roundState: 'REVEALED',
      rounds: [
        {
          number: 1,
          state: 'REVEALED',
          revealedAt: '2026-11-20T10:05:00Z',
          votes: [
            { voter: DEV1, card: '3', votedAt: '2026-11-20T10:01:00Z' },
            { voter: DEV2, card: '5', votedAt: '2026-11-20T10:02:00Z' },
            { voter: user(4, 'sm'), card: '5', votedAt: '2026-11-20T10:03:00Z' },
          ],
        },
      ],
    });
    await render(['SCRUM_MASTER'], user(4, 'sm'), [revealed]);
    expect(query('kn-poker-seat-dev1-card')?.textContent?.trim()).toBe('3');
    expect(query('kn-poker-deck')).toBeNull();
    query('kn-poker-estimate-button')!.click();
    const estimate = http.expectOne('/api/v1/projects/5/poker-votes/7/estimate');
    expect(estimate.request.body).toEqual({ effort: 5 });
    estimate.flush(vote({ ...revealed, state: 'CLOSED', estimate: 5, closedBy: user(4, 'sm') }));
    await fixture.whenStable();
    expect(query('kn-poker-empty')).toBeTruthy();
    expect(query('kn-poker-closed-vote-7')).toBeTruthy();
  });

  it('starts a new round after a reveal and keeps the earlier one', async () => {
    const revealed = vote({
      roundState: 'REVEALED',
      rounds: [{ number: 1, state: 'REVEALED', revealedAt: '2026-11-20T10:05:00Z', votes: [] }],
    });
    await render(['PRODUCT_OWNER'], user(9, 'po'), [revealed]);
    query('kn-poker-round-button')!.click();
    http.expectOne('/api/v1/projects/5/poker-votes/7/rounds').flush(
      vote({
        round: 2,
        rounds: [revealed.rounds[0], { number: 2, state: 'VOTING', revealedAt: null, votes: [] }],
      }),
    );
    await fixture.whenStable();
    expect(query('kn-poker-round')?.textContent).toContain('poker.round');
    expect(query('kn-poker-earlier-round-1')).toBeTruthy();
    expect(query('kn-poker-reveal-button')).toBeTruthy();
  });

  it('tells the error and reloads after a refused write', async () => {
    await render(['PRODUCT_OWNER'], user(9, 'po'), [vote()]);
    query('kn-poker-reveal-button')!.click();
    http
      .expectOne('/api/v1/projects/5/poker-votes/7/reveal')
      .flush({ code: 'APP_DISABLED' }, { status: 409, statusText: 'Conflict' });
    expect(notify).toHaveBeenCalled();
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    expect(query('kn-poker-empty')).toBeTruthy();
  });

  it('shows a retry when the votes cannot be read', async () => {
    TestBed.inject(ProjectContext).project.set(project(['TEAM_MEMBER']));
    fixture = TestBed.createComponent(PokerPanel);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('story', story);
    await fixture.whenStable();
    http.expectOne(list).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(query('kn-poker-error')).toBeTruthy();
    query('kn-poker-retry-button')!.click();
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    expect(query('kn-poker-empty')).toBeTruthy();
  });
});
