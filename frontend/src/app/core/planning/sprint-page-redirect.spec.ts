// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { sprintPageRedirect } from './sprint-page-redirect';

@Component({ template: '' })
class Page {}

describe('sprintPageRedirect', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'projects/:id',
            children: [
              { path: 'board', component: Page },
              { path: 'sprints/:sprint', redirectTo: sprintPageRedirect },
            ],
          },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  const url = () => TestBed.inject(Router).url;

  it('opens the task board on the sprint, whatever the query of the address', async () => {
    await harness.navigateByUrl('/projects/KAN/sprints/S7?sprint=S1');
    expect(url()).toBe('/projects/KAN/board?sprint=S7');
  });

  it('opens the board alone for a sprint it cannot name', async () => {
    await harness.navigateByUrl('/projects/KAN/sprints/S%207');
    expect(url()).toBe('/projects/KAN/board');
  });
});
