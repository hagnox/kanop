// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { Auth } from '../auth/auth';
import { legacyProjectUrlGuard } from './legacy-project-url-guard';

@Component({ template: '' })
class Page {}

describe('legacyProjectUrlGuard', () => {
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
            canMatch: [legacyProjectUrlGuard],
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'backlog' },
              { path: 'backlog', component: Page },
              { path: 'board', component: Page },
              { path: 'retrospective/:sprintId', component: Page },
            ],
          },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
  });

  const url = () => TestBed.inject(Router).url;
  const project = () =>
    vi.waitFor(() => http.expectOne('/api/v1/projects/5').flush({ id: 5, pkey: 'KAN' }));
  const sprint = () =>
    vi.waitFor(() =>
      http.expectOne('/api/v1/projects/5/sprints/33').flush({ id: 33, number: 7, ref: 'S7' }),
    );

  it('lets a URL with the project key through without reading anything', async () => {
    await harness.navigateByUrl('/projects/KAN/board?sprint=S7');
    http.verify();
    expect(url()).toBe('/projects/KAN/board?sprint=S7');
  });

  it('lets a visitor who is not signed in through, for the login to keep the address', async () => {
    signedIn = false;
    await harness.navigateByUrl('/projects/5/backlog');
    http.verify();
    expect(url()).toBe('/projects/5/backlog');
  });

  it('rewrites the project id into its key, page, query and fragment kept', async () => {
    const navigation = harness.navigateByUrl('/projects/5/backlog?story=12&tab=tests#c4');
    await project();
    await navigation;
    expect(url()).toBe('/projects/KAN/backlog?story=12&tab=tests#c4');
  });

  it('opens the project home of an id', async () => {
    const navigation = harness.navigateByUrl('/projects/5');
    await project();
    await navigation;
    expect(url()).toBe('/projects/KAN/backlog');
  });

  it('rewrites the sprint id of the board into its reference', async () => {
    const navigation = harness.navigateByUrl('/projects/5/board?sprint=33&task=9');
    await project();
    await sprint();
    await navigation;
    expect(url()).toBe('/projects/KAN/board?sprint=S7&task=9');
  });

  it('rewrites the sprint id of a retrospective into its reference', async () => {
    const navigation = harness.navigateByUrl('/projects/5/retrospective/33');
    await project();
    await sprint();
    await navigation;
    expect(url()).toBe('/projects/KAN/retrospective/S7');
  });

  it('keeps the id of a sprint it cannot read, the page then says so', async () => {
    const navigation = harness.navigateByUrl('/projects/5/board?sprint=33');
    await project();
    await vi.waitFor(() =>
      http
        .expectOne('/api/v1/projects/5/sprints/33')
        .flush(null, { status: 404, statusText: 'Not Found' }),
    );
    await navigation;
    expect(url()).toBe('/projects/KAN/board?sprint=33');
  });

  it('matches as is when the project cannot be loaded, the layout shows the error', async () => {
    const navigation = harness.navigateByUrl('/projects/5/backlog');
    await vi.waitFor(() =>
      http.expectOne('/api/v1/projects/5').flush(null, { status: 404, statusText: 'Not Found' }),
    );
    await navigation;
    expect(url()).toBe('/projects/5/backlog');
  });
});
