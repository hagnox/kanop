// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../events/testing';
import { ProjectContext } from '../project/project-context';
import { Project } from '../../model/project';
import { PokerVote } from '../../model/poker';
import { OpenPokerVotes, openPokerVotes } from './open-votes';
import { PokerApi } from './poker-api';

const project = (active: boolean, roles: Project['myRoles'] = ['TEAM_MEMBER']): Project =>
  ({
    id: 5,
    pkey: 'KAN',
    archived: false,
    myRoles: roles,
    owned: false,
    apps: [{ id: 'planning-poker', active }],
  }) as Project;

const vote = (storyId: number, state: PokerVote['state']): PokerVote =>
  ({ id: storyId * 10, projectId: 5, storyId, state }) as PokerVote;

describe('openPokerVotes', () => {
  let http: HttpTestingController;
  let events: FakeEvents;
  let votes: OpenPokerVotes;

  function create(value: Project) {
    TestBed.inject(ProjectContext).project.set(value);
    votes = TestBed.runInInjectionContext(() => openPokerVotes(signal(5)));
    TestBed.tick();
  }

  beforeEach(() => {
    events = new FakeEvents();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideFakeEvents(events)],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('follows the open votes from the list, the events and this tab own writes', () => {
    create(project(true));
    http.expectOne('/api/v1/projects/5/poker-votes').flush([vote(1, 'OPEN')]);
    expect(votes.has(1)).toBe(true);
    events.emit(kanopEvent('pokerVote.created', { projectId: 5, id: 20, item: vote(2, 'OPEN') }));
    events.emit(kanopEvent('pokerVote.updated', { projectId: 5, id: 10, item: vote(1, 'CLOSED') }));
    expect([...votes.storyIds()]).toEqual([2]);
    TestBed.inject(PokerApi).close(5, 20).subscribe();
    http.expectOne('/api/v1/projects/5/poker-votes/20/close').flush(vote(2, 'CLOSED'));
    expect(votes.storyIds().size).toBe(0);
  });

  it('asks nothing while the app is off or for a stakeholder', () => {
    create(project(false));
    expect(votes.storyIds().size).toBe(0);
    TestBed.inject(ProjectContext).project.set(project(true, ['STAKEHOLDER']));
    TestBed.tick();
    expect(votes.storyIds().size).toBe(0);
  });
});
