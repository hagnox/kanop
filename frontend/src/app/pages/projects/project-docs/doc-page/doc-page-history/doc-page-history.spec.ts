// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../../../core/events/testing';
import { ProjectContext } from '../../../../../core/project/project-context';
import { DocPageDiff, DocPageVersion, DocPageVersionSummary } from '../../../../../model/doc';
import { DocTreeStore } from '../../doc-tree-store';
import { docNode, docPage, docsProject, provideProjectDocs } from '../../testing';
import { DocPageHistory } from './doc-page-history';

@Component({ template: '' })
class Blank {}

const PAGES = '/api/v1/projects/5/docs/pages';
const PAGE = `${PAGES}/2`;
const BOB = { id: 3, username: 'bob', firstName: 'Bob', lastName: 'Martin' };

function summary(number: number, patch: Partial<DocPageVersionSummary> = {}) {
  return {
    number,
    title: 'Guide',
    author: BOB,
    createdAt: `2026-11-2${number}T10:00:00Z`,
    ...patch,
  } satisfies DocPageVersionSummary;
}

function version(number: number, body: string, patch: Partial<DocPageVersion> = {}) {
  return { ...summary(number), body, ...patch } satisfies DocPageVersion;
}

const VERSIONS = [summary(3), summary(2, { author: null }), summary(1, { title: 'Draft' })];

const DIFF: DocPageDiff = {
  from: 2,
  to: 3,
  titleChanged: false,
  lines: [
    { kind: 'REMOVED', oldNumber: 1, newNumber: null, text: 'Old text', count: null },
    { kind: 'ADDED', oldNumber: null, newNumber: 1, text: 'New text', count: null },
  ],
};

describe('DocPageHistory', () => {
  let http: HttpTestingController;
  let events: FakeEvents;
  let harness: RouterTestingHarness;
  let confirmed: boolean;
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> =>
    of(confirmed),
  );
  const notify = vi.fn((_text: unknown, _options: unknown) => of(undefined));
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    harness.routeNativeElement!.querySelector<T>(`[data-testid="${testId}"]`);

  beforeEach(() => {
    confirmed = true;
    open.mockClear();
    notify.mockClear();
    events = new FakeEvents();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              docs: {
                history: {
                  version: 'Version {{number}}',
                  unknownAuthor: 'Unknown author',
                  restored: 'Version {{version}} restored as version {{number}}.',
                  restoredSame: 'Same as {{version}}.',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
        DocTreeStore,
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        provideRouter([
          { path: 'docs/:pageId/history', component: DocPageHistory },
          { path: '**', component: Blank },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  // Not whenStable: a resource waiting for its (test) request keeps the application unstable.
  async function settle() {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  async function openHistory(
    query = '',
    roles = ['TEAM_MEMBER'],
    versions: DocPageVersionSummary[] = VERSIONS,
  ) {
    TestBed.inject(ProjectContext).project.set(docsProject({ myRoles: roles as never }));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/docs/2/history${query}`, DocPageHistory);
    http.expectOne(PAGES).flush([docNode({ id: 2, title: 'Guide' })]);
    http.expectOne(`${PAGE}/versions`).flush(versions);
    await settle();
  }

  it('lists the versions newest first with author and date, the newest marked current', async () => {
    await openHistory();
    http.expectOne(`${PAGE}/versions/3`).flush(version(3, '# Now'));
    await settle();
    const rows = el('kn-doc-history-versions')!.querySelectorAll('li');
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('Version 3');
    expect(rows[0].textContent).toContain('docs.history.current');
    expect(rows[0].textContent).toContain('Bob Martin');
    expect(rows[1].textContent).toContain('Unknown author');
    expect(rows[2].textContent).toContain('Draft');
    const date = rows[0].querySelector('time')!;
    expect(date.getAttribute('datetime')).toBeTruthy();
    expect(rows[0].textContent).toMatch(/ago|\d{4}/);
    expect(el('kn-doc-history-version-3')?.getAttribute('aria-current')).toBe('true');
    expect(el('kn-doc-history-title')?.textContent).toContain('docs.history.title');
  });

  it('reads the chosen version and offers its restore to a team member', async () => {
    await openHistory('?version=1');
    http.expectOne(`${PAGE}/versions/1`).flush(version(1, '# Old start', { title: 'Draft' }));
    await settle();
    expect(el('kn-doc-history-read-title')?.textContent).toContain('Draft');
    expect(el('kn-doc-history-body')?.querySelector('h1')?.textContent).toBe('Old start');
    expect(el('kn-doc-history-version-1')?.getAttribute('aria-current')).toBe('true');
    expect(el('kn-doc-history-restore-button')).toBeTruthy();
  });

  it('does not offer to restore the current version', async () => {
    await openHistory();
    http.expectOne(`${PAGE}/versions/3`).flush(version(3, 'x'));
    await settle();
    expect(el('kn-doc-history-restore-button')).toBeNull();
  });

  it('shows the history read only to a stakeholder', async () => {
    await openHistory('?version=1', ['STAKEHOLDER']);
    http.expectOne(`${PAGE}/versions/1`).flush(version(1, 'x'));
    await settle();
    expect(el('kn-doc-history-read')).toBeTruthy();
    expect(el('kn-doc-history-restore-button')).toBeNull();
  });

  it('compares the chosen version with the previous one by default', async () => {
    await openHistory('?view=changes');
    http.expectOne(`${PAGE}/diff?from=2&to=3`).flush(DIFF);
    await settle();
    expect(el('kn-doc-history-diff')?.querySelector('.line_removed')?.textContent).toContain(
      'Old text',
    );
    expect(el('kn-doc-history-diff')?.querySelector('.line_added')?.textContent).toContain(
      'New text',
    );
  });

  it('offers a retry when a version or a comparison fails to load', async () => {
    await openHistory();
    http.expectOne(`${PAGE}/versions/3`).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect(el('kn-doc-history-read-error')).toBeTruthy();

    await harness.navigateByUrl('/docs/2/history?view=changes');
    await settle();
    http.expectOne(`${PAGE}/diff?from=2&to=3`).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect(el('kn-doc-history-diff-error')).toBeTruthy();
  });

  it('compares older against newer whatever the order asked', async () => {
    await openHistory('?view=changes&version=1&compare=3');
    http.expectOne(`${PAGE}/diff?from=1&to=3`).flush({ ...DIFF, from: 1, to: 3 });
    await settle();
    expect(el('kn-doc-history-diff')).toBeTruthy();
  });

  it('compares the first version with the next one', async () => {
    await openHistory('?view=changes&version=1');
    http.expectOne(`${PAGE}/diff?from=1&to=2`).flush({ ...DIFF, from: 1, to: 2 });
    await settle();
    expect(el('kn-doc-history-diff')).toBeTruthy();
  });

  it('has nothing to compare on a page with a single version', async () => {
    await openHistory('?view=changes', ['TEAM_MEMBER'], [summary(1)]);
    expect(el('kn-doc-history-single')).toBeTruthy();
  });

  it('switches between reading and comparing', async () => {
    await openHistory();
    http.expectOne(`${PAGE}/versions/3`).flush(version(3, 'x'));
    await settle();
    el('kn-doc-history-view-changes')!.click();
    await settle();
    expect(TestBed.inject(Router).url).toContain('view=changes');
    http.expectOne(`${PAGE}/diff?from=2&to=3`).flush(DIFF);
    await settle();
    expect(el('kn-doc-history-diff')).toBeTruthy();
  });

  it('restores after confirmation as a new version and shows the current one', async () => {
    await openHistory('?version=1');
    http.expectOne(`${PAGE}/versions/1`).flush(version(1, 'x'));
    await settle();
    el('kn-doc-history-restore-button')!.click();
    await settle();
    expect(open).toHaveBeenCalledOnce();
    const restore = http.expectOne(`${PAGE}/versions/1/restore`);
    expect(restore.request.method).toBe('POST');
    expect(restore.request.body).toEqual({ baseVersion: 3 });
    restore.flush(
      docPage({ id: 2, title: 'Draft', version: 4, updatedAt: '2026-11-25T10:00:00Z' }),
    );
    http.expectOne(`${PAGE}/versions`).flush([summary(4, { title: 'Draft' }), ...VERSIONS]);
    await settle();
    expect(notify).toHaveBeenCalledWith('Version 1 restored as version 4.', {
      appearance: 'positive',
    });
    expect(TestBed.inject(Router).url).toBe('/docs/2/history');
    http.expectOne(`${PAGE}/versions/4`).flush(version(4, 'x', { title: 'Draft' }));
    await settle();
    expect(el('kn-doc-history-version-4')?.getAttribute('aria-current')).toBe('true');
    expect(TestBed.inject(DocTreeStore).find(2)?.title).toBe('Draft');
  });

  it('restores nothing when the confirmation is cancelled', async () => {
    confirmed = false;
    await openHistory('?version=1');
    http.expectOne(`${PAGE}/versions/1`).flush(version(1, 'x'));
    await settle();
    el('kn-doc-history-restore-button')!.click();
    await settle();
    http.expectNone(`${PAGE}/versions/1/restore`);
  });

  it('says so when the restored content was already the current one', async () => {
    await openHistory('?version=2');
    http.expectOne(`${PAGE}/versions/2`).flush(version(2, 'x'));
    await settle();
    el('kn-doc-history-restore-button')!.click();
    await settle();
    http.expectOne(`${PAGE}/versions/2/restore`).flush(docPage({ id: 2, version: 3 }));
    http.expectOne(`${PAGE}/versions`).flush(VERSIONS);
    await settle();
    expect(notify).toHaveBeenCalledWith('Same as 2.', { appearance: 'info' });
    http.expectOne(`${PAGE}/versions/3`).flush(version(3, 'x'));
  });

  it('reloads the list after a conflict on restore', async () => {
    await openHistory('?version=1');
    http.expectOne(`${PAGE}/versions/1`).flush(version(1, 'x'));
    await settle();
    el('kn-doc-history-restore-button')!.click();
    await settle();
    http
      .expectOne(`${PAGE}/versions/1/restore`)
      .flush(
        { code: 'DOC_PAGE_CONFLICT', message: 'stale', currentVersion: 4 },
        { status: 409, statusText: 'Conflict' },
      );
    expect(notify).toHaveBeenCalledWith(expect.any(String), {
      appearance: 'warning',
      label: 'docs.history.restoreFailed',
    });
    http.expectOne(`${PAGE}/versions`).flush([summary(4), ...VERSIONS]);
    await settle();
    expect(el('kn-doc-history-version-4')).toBeTruthy();
  });

  it('follows a save by someone else and a deletion', async () => {
    await openHistory();
    http.expectOne(`${PAGE}/versions/3`).flush(version(3, 'x'));
    await settle();
    events.emit(
      kanopEvent('docPage.updated', { projectId: 5, id: 2, item: docNode({ id: 2 }), actorId: 3 }),
    );
    http.expectOne(`${PAGE}/versions`).flush([summary(4), ...VERSIONS]);
    await settle();
    http.expectOne(`${PAGE}/versions/4`).flush(version(4, 'y'));
    await settle();
    expect(el('kn-doc-history-version-4')).toBeTruthy();
    events.emit(kanopEvent('docPage.deleted', { projectId: 5, id: 2, actorId: null }));
    await settle();
    expect(el('kn-doc-history-not-found')).toBeTruthy();
  });

  it('shows the not-found state for an unknown page and a retry on failure', async () => {
    TestBed.inject(ProjectContext).project.set(docsProject());
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/docs/2/history', DocPageHistory);
    http.expectOne(PAGES).flush([]);
    http
      .expectOne(`${PAGE}/versions`)
      .flush({ code: 'DOC_PAGE_NOT_FOUND' }, { status: 404, statusText: 'Not found' });
    await settle();
    expect(el('kn-doc-history-not-found')).toBeTruthy();
  });

  it('offers a retry when the versions cannot be read', async () => {
    TestBed.inject(ProjectContext).project.set(docsProject());
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/docs/2/history', DocPageHistory);
    http.expectOne(PAGES).flush([]);
    http.expectOne(`${PAGE}/versions`).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    el('kn-doc-history-retry-button')!.click();
    http.expectOne(`${PAGE}/versions`).flush(VERSIONS);
    await settle();
    http.expectOne(`${PAGE}/versions/3`).flush(version(3, 'x'));
    await settle();
    expect(el('kn-doc-history-versions')).toBeTruthy();
  });
});
