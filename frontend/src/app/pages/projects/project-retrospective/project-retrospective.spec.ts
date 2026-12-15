// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { BehaviorSubject, of } from 'rxjs';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Project, ProjectRole } from '../../../model/project';
import { RetrospectiveBoard, RetrospectiveCard } from '../../../model/retrospective';
import { ProjectRetrospective } from './project-retrospective';

const project = (roles: ProjectRole[], active = true): Project => ({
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
  myRoles: roles,
  owned: false,
  team: { id: 1, name: 'Team' },
  apps: [{ id: 'retrospective', active }],
});

const card = (overrides: Partial<RetrospectiveCard> = {}): RetrospectiveCard => ({
  id: 11,
  column: 'keep',
  text: 'Pairing',
  votes: 0,
  voted: false,
  mine: false,
  canEdit: false,
  canDelete: false,
  edited: false,
  action: null,
  ...overrides,
});

const board = (overrides: Partial<RetrospectiveBoard> = {}): RetrospectiveBoard => ({
  id: 3,
  sprintId: 9,
  template: 'KEEP_IMPROVE_IDEAS',
  state: 'OPEN',
  columns: ['keep', 'improve', 'ideas'],
  votesPerMember: 3,
  votesLeft: 3,
  canContribute: true,
  canManage: false,
  openedBy: null,
  openedAt: '2026-11-20T10:00:00Z',
  closedBy: null,
  closedAt: null,
  cards: [],
  ...overrides,
});

describe('ProjectRetrospective', () => {
  let fixture: ComponentFixture<ProjectRetrospective>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const base = '/api/v1/projects/5/retrospectives';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const confirm = vi.fn(() => of(true));

  async function render(roles: ProjectRole[], active = true) {
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ProjectRetrospective,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        provideFakeEvents(events),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ sprintId: '9' })),
            snapshot: { paramMap: convertToParamMap({ sprintId: '9' }) },
          },
        },
        { provide: TuiNotificationService, useValue: { open: vi.fn(() => of(undefined)) } },
        { provide: TuiDialogService, useValue: { open: confirm } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set(project(roles, active));
    fixture = TestBed.createComponent(ProjectRetrospective);
    fixture.detectChanges();
  }

  function answer(shown: RetrospectiveBoard | null) {
    http.expectOne('/api/v1/projects/5/sprints/9').flush({ id: 9, index: 2 });
    http.expectOne(`${base}?sprintId=9`).flush(shown ? [{ id: shown.id, sprintId: 9 }] : []);
    if (shown) {
      http.expectOne(`${base}/${shown.id}`).flush(shown);
    }
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('points to the apps settings and reads nothing while the app is off', async () => {
    await render(['SCRUM_MASTER'], false);
    expect(query('kn-retrospective-app-off')).not.toBeNull();
    expect(query('kn-retrospective-app-link')).not.toBeNull();
  });

  it('lets the Scrum Master open the board from a template', async () => {
    await render(['SCRUM_MASTER']);
    answer(null);
    expect(query('kn-retrospective-empty')).not.toBeNull();
    query('kn-retrospective-template-START_STOP_CONTINUE')!.click();
    query('kn-retrospective-open')!.click();
    const open = http.expectOne(base);
    expect(open.request.body).toEqual({ sprintId: 9, template: 'START_STOP_CONTINUE' });
    open.flush(board({ template: 'START_STOP_CONTINUE', columns: ['start', 'stop', 'continue'] }));
    fixture.detectChanges();
    expect(query('kn-retrospective-column-stop')).not.toBeNull();
  });

  it('does not offer a team member to open the board', async () => {
    await render(['TEAM_MEMBER']);
    answer(null);
    expect(query('kn-retrospective-open')).toBeNull();
  });

  it('adds a card to a column and shows the cards without author', async () => {
    await render(['TEAM_MEMBER']);
    answer(
      board({ cards: [card(), card({ id: 12, mine: true, canEdit: true, canDelete: true })] }),
    );
    expect(query('kn-retrospective-card-11-mine')).toBeNull();
    expect(query('kn-retrospective-card-12-mine')).not.toBeNull();
    expect(query('kn-retrospective-card-11-edit')).toBeNull();
    expect(query('kn-retrospective-card-12-edit')).not.toBeNull();
    await fixture.whenStable();
    const input = query<HTMLTextAreaElement>('kn-retrospective-column-ideas-input')!;
    input.value = 'Cache the build';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    query('kn-retrospective-column-ideas-add')!.click();
    const add = http.expectOne(`${base}/3/cards`);
    expect(add.request.body).toEqual({ column: 'ideas', text: 'Cache the build' });
    add.flush(board({ cards: [card({ column: 'ideas', text: 'Cache the build', mine: true })] }));
    fixture.detectChanges();
    expect(query('kn-retrospective-column-ideas-count')!.textContent!.trim()).toBe('1');
  });

  it('votes and takes the vote back, and hides voting once no vote is left', async () => {
    await render(['TEAM_MEMBER']);
    answer(board({ cards: [card(), card({ id: 12, voted: true, votes: 2 })], votesLeft: 0 }));
    expect(query('kn-retrospective-card-11-vote')).toBeNull();
    expect(query('kn-retrospective-card-11-votes')).not.toBeNull();
    query('kn-retrospective-card-12-vote')!.click();
    const unvote = http.expectOne(`${base}/3/cards/12/vote`);
    expect(unvote.request.method).toBe('DELETE');
    unvote.flush(board({ cards: [card(), card({ id: 12, votes: 1 })], votesLeft: 1 }));
    fixture.detectChanges();
    query('kn-retrospective-card-11-vote')!.click();
    expect(http.expectOne(`${base}/3/cards/11/vote`).request.method).toBe('POST');
  });

  it('follows the board changes of the others live', async () => {
    await render(['TEAM_MEMBER']);
    answer(board());
    events.emit(kanopEvent('retrospective.updated', { projectId: 5, id: 3, item: null }));
    http.expectOne(`${base}/3`).flush(board({ cards: [card({ text: 'From someone else' })] }));
    fixture.detectChanges();
    expect(query('kn-retrospective-card-11-text')!.textContent).toContain('From someone else');
    events.emit(
      kanopEvent('retrospective.updated', {
        projectId: 5,
        id: 4,
        item: board({ id: 4, sprintId: 8 }),
      }),
    );
    fixture.detectChanges();
    expect(query('kn-retrospective-card-11')).not.toBeNull();
  });

  it('lets the Scrum Master close the board after a confirmation', async () => {
    await render(['SCRUM_MASTER']);
    answer(board({ canManage: true }));
    query('kn-retrospective-close')!.click();
    expect(confirm).toHaveBeenCalled();
    http.expectOne(`${base}/3/close`).flush(board({ state: 'CLOSED', canContribute: false }));
    fixture.detectChanges();
    expect(query('kn-retrospective-closed')).not.toBeNull();
    expect(query('kn-retrospective-column-keep-input')).toBeNull();
  });

  it('shows a stakeholder the board read only', async () => {
    await render(['STAKEHOLDER']);
    answer(board({ canContribute: false, votesLeft: 0, cards: [card()] }));
    expect(query('kn-retrospective-readonly')).not.toBeNull();
    expect(query('kn-retrospective-column-keep-input')).toBeNull();
    expect(query('kn-retrospective-card-11-vote')).toBeNull();
  });
});
