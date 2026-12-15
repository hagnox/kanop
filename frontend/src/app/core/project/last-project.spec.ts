// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Auth } from '../auth/auth';
import { LAST_PROJECT_STORAGE_KEY, LastProject, projectRefOfUrl } from './last-project';
import { ProjectContext } from './project-context';

@Component({ template: '' })
class Blank {}

describe('LastProject', () => {
  const me = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin: false };
  const project = { id: 5, pkey: 'KAN', name: 'Kanop' } as never;
  let service: LastProject;
  let router: Router;

  function setUp(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'projects/:id/:tab', component: Blank },
          { path: 'profile', component: Blank },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(Auth).me.set(me);
    service = TestBed.inject(LastProject);
    router = TestBed.inject(Router);
  }

  afterEach(() => localStorage.removeItem(LAST_PROJECT_STORAGE_KEY));

  it('reads the project key, or the id of an older link, of a project url only', () => {
    expect(projectRefOfUrl('/projects/KAN/board?sprint=S3')).toBe('KAN');
    expect(projectRefOfUrl('/projects/KAN')).toBe('KAN');
    expect(projectRefOfUrl('/projects/12/board?sprint=S3')).toBe(12);
    expect(projectRefOfUrl('/projects')).toBeNull();
    expect(projectRefOfUrl('/profile/tokens')).toBeNull();
  });

  it('remembers the last page of the open project and keeps it on other pages', async () => {
    setUp();
    TestBed.inject(ProjectContext).set(project);
    await router.navigateByUrl('/projects/KAN/board?sprint=S3');
    TestBed.tick();
    expect(service.project()).toEqual({
      userId: 1,
      id: 5,
      pkey: 'KAN',
      name: 'Kanop',
      url: '/projects/KAN/board?sprint=S3',
    });
    TestBed.inject(ProjectContext).clear();
    await router.navigateByUrl('/profile');
    TestBed.tick();
    expect(service.project()?.url).toBe('/projects/KAN/board?sprint=S3');
    expect(JSON.parse(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)!).id).toBe(5);
  });

  it('restores the stored project for the same user only', () => {
    localStorage.setItem(
      LAST_PROJECT_STORAGE_KEY,
      JSON.stringify({
        userId: 1,
        id: 5,
        pkey: 'KAN',
        name: 'Kanop',
        url: '/projects/KAN/backlog',
      }),
    );
    setUp();
    expect(service.project()?.name).toBe('Kanop');
    TestBed.inject(Auth).me.set({ ...me, id: 2 });
    expect(service.project()).toBeNull();
  });

  it('ignores a malformed stored value', () => {
    localStorage.setItem(LAST_PROJECT_STORAGE_KEY, '{not json');
    setUp();
    expect(service.project()).toBeNull();
    localStorage.setItem(
      LAST_PROJECT_STORAGE_KEY,
      JSON.stringify({ userId: 1, id: 5, pkey: 'KAN', name: 'Kanop', url: '/profile' }),
    );
    TestBed.resetTestingModule();
    setUp();
    expect(service.project()).toBeNull();
  });

  it('forgets the project once it is not found any more', async () => {
    localStorage.setItem(
      LAST_PROJECT_STORAGE_KEY,
      JSON.stringify({
        userId: 1,
        id: 5,
        pkey: 'KAN',
        name: 'Kanop',
        url: '/projects/KAN/backlog',
      }),
    );
    setUp();
    await router.navigateByUrl('/projects/KAN/backlog');
    TestBed.inject(ProjectContext).notFound.set(true);
    TestBed.tick();
    expect(service.project()).toBeNull();
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).toBeNull();
  });

  it('does not record the open project again right after forget()', async () => {
    setUp();
    TestBed.inject(ProjectContext).set(project);
    await router.navigateByUrl('/projects/KAN/planning');
    TestBed.tick();
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).not.toBeNull();
    service.forget();
    TestBed.tick();
    expect(service.project()).toBeNull();
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).toBeNull();
  });

  it('forgets on sign out a page the project wrote while the logout was in flight', async () => {
    setUp();
    const context = TestBed.inject(ProjectContext);
    context.set(project);
    await router.navigateByUrl('/projects/KAN/planning');
    TestBed.tick();
    service.forget();
    await router.navigateByUrl('/projects/KAN/planning?release=2');
    TestBed.tick();
    TestBed.inject(Auth).clear();
    TestBed.tick();
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).toBeNull();
    await router.navigateByUrl('/projects/KAN/planning?release=3');
    TestBed.tick();
    expect(localStorage.getItem(LAST_PROJECT_STORAGE_KEY)).toBeNull();
  });

  it('keeps the stored project when the app starts signed out', () => {
    localStorage.setItem(
      LAST_PROJECT_STORAGE_KEY,
      JSON.stringify({
        userId: 1,
        id: 5,
        pkey: 'KAN',
        name: 'Kanop',
        url: '/projects/KAN/backlog',
      }),
    );
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(LastProject);
    TestBed.tick();
    TestBed.inject(Auth).me.set(me);
    TestBed.tick();
    expect(TestBed.inject(LastProject).project()?.name).toBe('Kanop');
  });

  it('keeps working when Web Storage is blocked', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setUp();
    expect(service.project()).toBeNull();
    expect(() => service.forget()).not.toThrow();
    get.mockRestore();
    set.mockRestore();
  });
});
