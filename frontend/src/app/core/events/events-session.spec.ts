// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { Project, ProjectRole } from '../../model/project';
import { User } from '../../model/user';
import { Auth } from '../auth/auth';
import { ProjectContext } from '../project/project-context';
import { Events } from './events';
import { EventsSession } from './events-session';

const user = (overrides: Partial<User> = {}): User => ({
  id: 1,
  username: 'jdoe',
  email: '',
  firstName: 'John',
  lastName: 'Doe',
  admin: false,
  ...overrides,
});

const shown = (privateProject: boolean, myRoles: ProjectRole[] = []): Project =>
  ({ id: 8, privateProject, myRoles, owned: false, archived: false }) as Project;

describe('EventsSession', () => {
  let auth: Auth;
  let context: ProjectContext;
  let events: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    watch: ReturnType<typeof vi.fn>;
    signedOut: Subject<void>;
  };

  beforeEach(() => {
    events = { start: vi.fn(), stop: vi.fn(), watch: vi.fn(), signedOut: new Subject<void>() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Events, useValue: events },
      ],
    });
    auth = TestBed.inject(Auth);
    context = TestBed.inject(ProjectContext);
    TestBed.inject(EventsSession);
    TestBed.tick();
    events.start.mockClear();
    events.stop.mockClear();
    events.watch.mockClear();
  });

  it('starts the stream once signed in and stops it at sign-out', () => {
    auth.me.set(user());
    TestBed.tick();
    expect(events.start).toHaveBeenCalledTimes(1);
    expect(events.start).toHaveBeenCalledWith(1);

    auth.me.set(user({ firstName: 'Jo' }));
    TestBed.tick();
    expect(events.start).toHaveBeenCalledTimes(1);

    auth.clear();
    TestBed.tick();
    expect(events.stop).toHaveBeenCalledTimes(2);
    expect(events.start).toHaveBeenCalledTimes(1);
  });

  it('restarts the stream for another user', () => {
    auth.me.set(user());
    TestBed.tick();
    auth.me.set(user({ id: 2 }));
    TestBed.tick();
    expect(events.stop).toHaveBeenCalledTimes(2);
    expect(events.start).toHaveBeenCalledTimes(2);
    expect(events.start).toHaveBeenLastCalledWith(2);
  });

  it('watches the shown project only when it is public and the user is not in it', () => {
    auth.me.set(user());
    context.project.set(shown(false));
    TestBed.tick();
    expect(events.watch).toHaveBeenLastCalledWith(8);

    context.project.set(shown(false, ['TEAM_MEMBER']));
    TestBed.tick();
    expect(events.watch).toHaveBeenLastCalledWith(null);

    context.project.set(shown(true));
    TestBed.tick();
    expect(events.watch).toHaveBeenLastCalledWith(null);

    auth.me.set(user({ admin: true }));
    context.project.set(shown(false));
    TestBed.tick();
    expect(events.watch).toHaveBeenLastCalledWith(null);
  });

  it('goes through the sign-in flow when the stream reports the end of the session', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    auth.me.set(user());
    events.signedOut.next();
    expect(auth.me()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/' } });
  });
});
