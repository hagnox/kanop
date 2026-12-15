// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokerApi } from './poker-api';

describe('PokerApi', () => {
  let api: PokerApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PokerApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the open votes of a project or the votes of a story', () => {
    api.list(5).subscribe();
    expect(http.expectOne('/api/v1/projects/5/poker-votes').request.method).toBe('GET');
    api.list(5, 9).subscribe();
    http.expectOne('/api/v1/projects/5/poker-votes?storyId=9').flush([]);
  });

  it('opens a vote and plays a card', () => {
    api.open(5, 9).subscribe();
    const open = http.expectOne('/api/v1/projects/5/poker-votes?storyId=9');
    expect(open.request.method).toBe('POST');
    open.flush({});
    api.play(5, 3, '8').subscribe();
    const play = http.expectOne('/api/v1/projects/5/poker-votes/3/card');
    expect(play.request.method).toBe('PUT');
    expect(play.request.body).toEqual({ card: '8' });
    play.flush({});
  });

  it('reveals, starts a round, sets the estimate and closes', () => {
    api.reveal(5, 3).subscribe();
    http.expectOne('/api/v1/projects/5/poker-votes/3/reveal').flush({});
    api.newRound(5, 3).subscribe();
    http.expectOne('/api/v1/projects/5/poker-votes/3/rounds').flush({});
    api.estimate(5, 3, 5).subscribe();
    const estimate = http.expectOne('/api/v1/projects/5/poker-votes/3/estimate');
    expect(estimate.request.body).toEqual({ effort: 5 });
    estimate.flush({});
    api.close(5, 3).subscribe();
    http.expectOne('/api/v1/projects/5/poker-votes/3/close').flush({});
  });
});
