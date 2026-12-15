// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Member } from '../../model/project';
import { User } from '../../model/user';
import { Auth } from '../auth/auth';
import { ActorNames, MEMBERS_FRESH_MS } from './actor-names';

const member = (id: number, firstName: string): Member =>
  ({
    user: { id, username: firstName.toLowerCase(), firstName, lastName: 'Doe' },
    roles: ['TEAM_MEMBER'],
    source: null,
    teamRole: null,
    owner: false,
  }) satisfies Member;

describe('ActorNames', () => {
  let names: ActorNames;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    names = TestBed.inject(ActorNames);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'me',
      firstName: 'Mia',
      lastName: 'Self',
    } as User);
  });

  afterEach(() => http.verify());

  it('names the signed-in user without a request, and nobody for a server job', async () => {
    expect(await firstValueFrom(names.of(3, 1))).toBe('Mia Self');
    expect(await firstValueFrom(names.of(3, null))).toBeNull();
  });

  it('reads the members once per project', async () => {
    const first = firstValueFrom(names.of(3, 7));
    http.expectOne('/api/v1/projects/3/members').flush([member(7, 'Alice'), member(8, 'Bob')]);
    expect(await first).toBe('Alice Doe');
    expect(await firstValueFrom(names.of(3, 8))).toBe('Bob Doe');
  });

  it('trusts a fresh list for an unknown id, and reads a stale one again', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const first = firstValueFrom(names.of(3, 7));
    http.expectOne('/api/v1/projects/3/members').flush([member(7, 'Alice')]);
    await first;
    expect(await firstValueFrom(names.of(3, 9))).toBeNull();
    http.expectNone('/api/v1/projects/3/members');

    now.mockReturnValue(1_000_000 + MEMBERS_FRESH_MS);
    const newcomer = firstValueFrom(names.of(3, 9));
    http.expectOne('/api/v1/projects/3/members').flush([member(7, 'Alice'), member(9, 'Nina')]);
    expect(await newcomer).toBe('Nina Doe');
    expect(await firstValueFrom(names.of(3, 42))).toBeNull();
    http.expectNone('/api/v1/projects/3/members');
    now.mockRestore();
  });

  it('gives no name when the members cannot be read, and tries again next time', async () => {
    const refused = firstValueFrom(names.of(3, 7));
    http
      .expectOne('/api/v1/projects/3/members')
      .flush(null, { status: 404, statusText: 'Not Found' });
    expect(await refused).toBeNull();
    const later = firstValueFrom(names.of(3, 7));
    http.expectOne('/api/v1/projects/3/members').flush([member(7, 'Alice')]);
    expect(await later).toBe('Alice Doe');
  });
});
