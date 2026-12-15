// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { team } from '../../core/team/testing';
import { TeamDirectory } from './team-directory';

describe('TeamDirectory', () => {
  let directory: TeamDirectory;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), TeamDirectory],
    });
    directory = TestBed.inject(TeamDirectory);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the teams sorted by name, case-insensitively', () => {
    directory.load();
    expect(directory.loading()).toBe(true);
    http
      .expectOne('/api/v1/teams')
      .flush([
        team({ id: 1, name: 'zeta' }),
        team({ id: 2, name: 'Alpha' }),
        team({ id: 3, name: 'beta' }),
      ]);
    expect(directory.teams().map((item) => item.name)).toEqual(['Alpha', 'beta', 'zeta']);
    expect(directory.loading()).toBe(false);
    expect(directory.empty()).toBe(false);
  });

  it('keeps the failure code', () => {
    directory.load();
    http
      .expectOne('/api/v1/teams')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    expect(directory.failureCode()).toBe('FORBIDDEN');
    expect(directory.empty()).toBe(false);
  });

  it('upserts and removes teams', () => {
    directory.upsert(team({ id: 1, name: 'Core' }));
    directory.upsert(team({ id: 2, name: 'Apps' }));
    directory.upsert(team({ id: 1, name: 'Zoo' }));
    expect(directory.teams().map((item) => item.name)).toEqual(['Apps', 'Zoo']);
    directory.remove(2);
    expect(directory.teams().map((item) => item.id)).toEqual([1]);
  });
});
