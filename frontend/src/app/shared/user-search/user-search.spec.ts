// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, configureAdminTest } from '../../core/admin/testing';
import { UserSummary } from '../../model/project';
import { userLabel } from '../../model/user';
import { UserSearch } from './user-search';

const user = (id: number, username: string): UserSummary => ({
  id,
  username,
  firstName: username,
  lastName: 'X',
});

describe('UserSearch', () => {
  let fixture: ComponentFixture<UserSearch>;
  let bed: AdminTestBed;
  type Internals = {
    control: { setValue(value: unknown): void; value: unknown };
    candidates(): UserSummary[];
    stringify(value: unknown): string;
  };
  const internals = () => fixture.componentInstance as unknown as Internals;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 400));

  beforeEach(async () => {
    bed = await configureAdminTest(UserSearch);
    fixture = TestBed.createComponent(UserSearch);
    fixture.componentRef.setInput('label', 'project.members.searchUser');
    fixture.componentRef.setInput('testId', 'kn-test-user-input');
    fixture.componentRef.setInput('exclude', [3]);
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('labels a user with the full name and the username', () => {
    expect(userLabel(user(4, 'bobby'))).toBe('bobby X (bobby)');
    expect(internals().stringify('bo')).toBe('bo');
    expect(internals().stringify(user(4, 'bobby'))).toBe('bobby X (bobby)');
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="kn-test-user-input"]',
    );
    expect(input).toBeTruthy();
  });

  it('searches from two characters, debounced, without the excluded users', async () => {
    internals().control.setValue('a');
    await wait();
    bed.http.expectNone((r) => r.url === '/api/v1/users');

    internals().control.setValue('bo');
    internals().control.setValue('bob');
    await wait();
    const req = bed.http.expectOne((r) => r.url === '/api/v1/users');
    expect(req.request.params.get('query')).toBe('bob');
    req.flush([user(3, 'bob'), user(4, 'bobby')]);
    expect(internals().candidates()).toEqual([user(4, 'bobby')]);
  });

  it('selects a picked user, clears the selection while typing, resets when cleared outside', async () => {
    const component = fixture.componentInstance;
    internals().control.setValue(user(4, 'bobby'));
    expect(component.selected()).toEqual(user(4, 'bobby'));

    internals().control.setValue('bo');
    expect(component.selected()).toBeNull();

    internals().control.setValue(user(4, 'bobby'));
    component.selected.set(null);
    await fixture.whenStable();
    expect(internals().control.value).toBeNull();
  });
});
