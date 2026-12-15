// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Member, Project } from '../../model/project';
import { currentMemberIds } from './current-member-ids';
import { ProjectContext } from './project-context';

function project(id: number): Project {
  return {
    id,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: [],
    owned: false,
    team: { id: 1, name: 'Team' },
  };
}

const member = (id: number) =>
  ({ user: { id, username: `u${id}`, firstName: 'U', lastName: `${id}` } }) as Member;

describe('currentMemberIds', () => {
  let http: HttpTestingController;
  let context: ProjectContext;
  let ids: Signal<ReadonlySet<number> | null>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    context = TestBed.inject(ProjectContext);
    ids = TestBed.runInInjectionContext(() => currentMemberIds());
  });

  afterEach(() => http.verify());

  it('reads the members of the page project, again when the project changes', () => {
    expect(ids()).toBeNull();
    context.set(project(5));
    TestBed.tick();
    http.expectOne('/api/v1/projects/5/members').flush([member(1), member(2)]);
    expect([...ids()!]).toEqual([1, 2]);

    context.set(project(6));
    TestBed.tick();
    http.expectOne('/api/v1/projects/6/members').flush([member(3)]);
    expect([...ids()!]).toEqual([3]);
  });

  it('gives null when the list cannot be read, so the filters keep everyone together', () => {
    context.set(project(5));
    TestBed.tick();
    http
      .expectOne('/api/v1/projects/5/members')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    expect(ids()).toBeNull();
  });
});
