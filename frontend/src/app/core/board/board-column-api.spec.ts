// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BoardColumnApi } from './board-column-api';
import { KanbanApi } from './kanban-api';

describe('BoardColumnApi and KanbanApi', () => {
  it('call the column and kanban endpoints', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const columns = TestBed.inject(BoardColumnApi);
    const kanban = TestBed.inject(KanbanApi);
    const http = TestBed.inject(HttpTestingController);
    columns.list(5, 'SCRUM').subscribe();
    http.expectOne('/api/v1/projects/5/board-columns?board=SCRUM').flush([]);
    columns.create(5, 'KANBAN', { name: 'Test', category: 'IN_PROGRESS', wipLimit: 2 }).subscribe();
    expect(http.expectOne('/api/v1/projects/5/board-columns?board=KANBAN').request.body.name).toBe(
      'Test',
    );
    columns.move(5, 9, 1).subscribe();
    expect(http.expectOne('/api/v1/projects/5/board-columns/9/position').request.body).toEqual({
      rank: 1,
    });
    columns.delete(5, 9).subscribe();
    expect(http.expectOne('/api/v1/projects/5/board-columns/9').request.method).toBe('DELETE');
    kanban.move(5, 3, 9, 2).subscribe();
    expect(http.expectOne('/api/v1/projects/5/kanban/stories/3').request.body).toEqual({
      columnId: 9,
      rank: 2,
    });
    http.verify();
  });
});
