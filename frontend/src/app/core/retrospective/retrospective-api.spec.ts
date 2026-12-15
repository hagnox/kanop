// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RetrospectiveApi } from './retrospective-api';

describe('RetrospectiveApi', () => {
  let api: RetrospectiveApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/retrospectives';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RetrospectiveApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('finds the board of a sprint and reads it', () => {
    api.listForSprint(5, 9).subscribe();
    const list = http.expectOne(`${base}?sprintId=9`);
    expect(list.request.method).toBe('GET');
    list.flush([]);
    api.get(5, 3).subscribe();
    http.expectOne(`${base}/3`).flush({});
  });

  it('opens and closes a board', () => {
    api.open(5, 9, 'START_STOP_CONTINUE').subscribe();
    const open = http.expectOne(base);
    expect(open.request.method).toBe('POST');
    expect(open.request.body).toEqual({ sprintId: 9, template: 'START_STOP_CONTINUE' });
    open.flush({});
    api.close(5, 3).subscribe();
    expect(http.expectOne(`${base}/3/close`).request.method).toBe('POST');
  });

  it('writes, votes and turns cards into actions', () => {
    api.addCard(5, 3, { column: 'keep', text: 'Demo' }).subscribe();
    expect(http.expectOne(`${base}/3/cards`).request.method).toBe('POST');
    api.updateCard(5, 3, 7, { column: 'ideas', text: 'Demo' }).subscribe();
    expect(http.expectOne(`${base}/3/cards/7`).request.method).toBe('PUT');
    api.deleteCard(5, 3, 7).subscribe();
    expect(http.expectOne(`${base}/3/cards/7`).request.method).toBe('DELETE');
    api.vote(5, 3, 7).subscribe();
    expect(http.expectOne(`${base}/3/cards/7/vote`).request.method).toBe('POST');
    api.unvote(5, 3, 7).subscribe();
    expect(http.expectOne(`${base}/3/cards/7/vote`).request.method).toBe('DELETE');
    api.createAction(5, 3, 7, { kind: 'TASK', taskType: 'URGENT' }).subscribe();
    const action = http.expectOne(`${base}/3/cards/7/action`);
    expect(action.request.body).toEqual({ kind: 'TASK', taskType: 'URGENT' });
  });
});
