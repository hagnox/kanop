// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { Auth } from '../auth/auth';
import { storyPageGuard } from './story-page-guard';

@Component({ template: '' })
class Page {}

describe('storyPageGuard', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let signedIn: boolean;

  beforeEach(async () => {
    signedIn = true;
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: { ensureLoaded: () => of(signedIn ? { id: 1 } : null) } },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'projects/:id',
            children: [
              { path: 'backlog', component: Page },
              { path: 'stories/:uid', canMatch: [storyPageGuard], children: [] },
            ],
          },
          { path: '**', component: Page },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
  });

  const url = () => TestBed.inject(Router).url;
  const project = () =>
    vi.waitFor(() => http.expectOne('/api/v1/projects/KAN').flush({ id: 5, pkey: 'KAN' }));

  it('opens the story of the reference in the backlog', async () => {
    const navigation = harness.navigateByUrl('/projects/KAN/stories/12');
    await project();
    await vi.waitFor(() =>
      http.expectOne('/api/v1/projects/5/stories/KAN-12').flush({ id: 412, uid: 12 }),
    );
    await navigation;
    expect(url()).toBe('/projects/KAN/backlog?story=412');
  });

  it('opens the backlog alone when the story cannot be read', async () => {
    const navigation = harness.navigateByUrl('/projects/KAN/stories/99');
    await project();
    await vi.waitFor(() =>
      http
        .expectOne('/api/v1/projects/5/stories/KAN-99')
        .flush(null, { status: 404, statusText: 'Not Found' }),
    );
    await navigation;
    expect(url()).toBe('/projects/KAN/backlog');
  });

  it('lets a visitor who is not signed in through, for the login to keep the address', async () => {
    signedIn = false;
    await harness.navigateByUrl('/projects/KAN/stories/12');
    http.verify();
    expect(url()).toBe('/projects/KAN/stories/12');
  });

  it('does not match a story number that is not one', async () => {
    await harness.navigateByUrl('/projects/KAN/stories/x');
    http.verify();
    expect(url()).toBe('/projects/KAN/stories/x');
  });
});
