// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../core/events/testing';
import { ProjectContext } from '../../core/project/project-context';
import { DocBacklink, DocBacklinkSource } from '../../model/doc';
import { vi } from 'vitest';
import { DocBacklinks } from './doc-backlinks';

function backlink(patch: Partial<DocBacklink> & Pick<DocBacklink, 'id'>): DocBacklink {
  return {
    uid: patch.id,
    reference: `KAN-D${patch.id}`,
    parentId: null,
    rank: 0,
    title: `Page ${patch.id}`,
    updatedAt: '2026-11-20T10:00:00Z',
    updatedBy: { id: 3, username: 'sm', firstName: 'Sam', lastName: 'Master' },
    projectId: 5,
    projectKey: 'KAN',
    ...patch,
  };
}

describe('DocBacklinks', () => {
  let fixture: ComponentFixture<DocBacklinks>;
  let http: HttpTestingController;
  let events: FakeEvents;
  let counts: number[];
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const text = (testid: string) => query(testid)?.textContent?.replace(/\s+/g, ' ').trim();

  async function render(source: DocBacklinkSource = 'stories', itemId = 12, uid = 12) {
    events = new FakeEvents();
    counts = [];
    await TestBed.configureTestingModule({
      imports: [
        DocBacklinks,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTaiga(),
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set({
      id: 5,
      pkey: 'KAN',
      name: 'Kanop',
      description: null,
      startDate: null,
      endDate: null,
      privateProject: false,
      archived: false,
      planningPoker: 'FIBONACCI',
      owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
      myRoles: ['STAKEHOLDER'],
      owned: false,
      team: { id: 1, name: 'Team' },
    });
    fixture = TestBed.createComponent(DocBacklinks);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('itemId', itemId);
    fixture.componentRef.setInput('uid', uid);
    fixture.componentInstance.countChange.subscribe((count) => counts.push(count));
    fixture.detectChanges();
  }

  function answer(pages: DocBacklink[], source = 'stories', itemId = 12) {
    http.expectOne(`/api/v1/projects/5/${source}/${itemId}/doc-pages`).flush(pages);
    fixture.detectChanges();
  }

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('lists the citing pages with a link to each, in their own project', async () => {
    await render();
    expect(query('kn-doc-backlinks-loading')).not.toBeNull();
    answer([
      backlink({ id: 4 }),
      backlink({ id: 9, projectId: 8, projectKey: 'OPS', reference: 'OPS-D2' }),
      backlink({
        id: 11,
        projectId: null,
        projectKey: null,
        spaceId: 3,
        spaceKey: 'HB',
        reference: 'HB-D1',
      }),
    ]);

    expect(query('kn-doc-backlinks-loading')).toBeNull();
    expect(query<HTMLAnchorElement>('kn-doc-backlink-4-link')?.getAttribute('href')).toBe(
      '/projects/KAN/docs/4',
    );
    expect(text('kn-doc-backlink-4-link')).toBe('Page 4');
    expect(text('kn-doc-backlink-4-reference')).toBe('KAN-D4');
    expect(text('kn-doc-backlink-4-author')).toBe('Sam Master');
    expect(query<HTMLAnchorElement>('kn-doc-backlink-9-link')?.getAttribute('href')).toBe(
      '/projects/OPS/docs/9',
    );
    expect(text('kn-doc-backlink-9-project')).toBe('docs.backlinks.otherProject');
    expect(query('kn-doc-backlink-4-project')).toBeNull();
    expect(query<HTMLAnchorElement>('kn-doc-backlink-11-link')?.getAttribute('href')).toBe(
      '/spaces/HB/11',
    );
    expect(text('kn-doc-backlink-11-project')).toBe('docs.backlinks.inSpace');
    expect(counts).toEqual([3]);
  });

  it('shows the empty state with the reference to write, per kind of item', async () => {
    await render('tasks', 21, 7);
    answer([], 'tasks', 21);

    expect(text('kn-doc-backlinks-empty')).toContain('docs.backlinks.empty.tasks');
    expect(text('kn-doc-backlinks-empty-reference')).toContain('KAN-T7');
    expect(query<HTMLAnchorElement>('kn-doc-backlinks-open-docs')?.getAttribute('href')).toBe(
      '/projects/KAN/docs',
    );
    expect(counts).toEqual([0]);
  });

  it('uses the F letter for a feature', async () => {
    await render('features', 2, 3);
    answer([], 'features', 2);
    expect(text('kn-doc-backlinks-empty-reference')).toContain('KAN-F3');
  });

  it('offers a retry when the list cannot be read', async () => {
    await render();
    http
      .expectOne('/api/v1/projects/5/stories/12/doc-pages')
      .flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(query('kn-doc-backlinks-error')).not.toBeNull();

    query<HTMLButtonElement>('kn-doc-backlinks-retry')!.click();
    fixture.detectChanges();
    answer([backlink({ id: 4 })]);
    expect(query('kn-doc-backlinks-error')).toBeNull();
    expect(query('kn-doc-backlink-4')).not.toBeNull();
  });

  it('reads the list again once after a burst of page events, keeping it on screen', async () => {
    vi.useFakeTimers();
    await render();
    answer([backlink({ id: 4 })]);

    events.emit(kanopEvent('docPage.updated', { projectId: 5, id: 4 }));
    events.emit(kanopEvent('docPage.created', { projectId: 5, id: 6 }));
    events.emit(kanopEvent('story.updated', { projectId: 5, id: 12 }));
    vi.advanceTimersByTime(299);
    http.expectNone('/api/v1/projects/5/stories/12/doc-pages');
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(query('kn-doc-backlinks-loading')).toBeNull();
    expect(query('kn-doc-backlink-4')).not.toBeNull();
    answer([backlink({ id: 4 }), backlink({ id: 6 })]);

    expect(query('kn-doc-backlink-6')).not.toBeNull();
    expect(counts).toEqual([1, 2]);
  });

  it('keeps the list when a live refresh fails', async () => {
    vi.useFakeTimers();
    await render();
    answer([backlink({ id: 4 })]);

    events.emit(kanopEvent('docPage.deleted', { projectId: 5, id: 4 }));
    vi.advanceTimersByTime(300);
    http
      .expectOne('/api/v1/projects/5/stories/12/doc-pages')
      .flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect(query('kn-doc-backlinks-error')).toBeNull();
    expect(query('kn-doc-backlink-4')).not.toBeNull();
  });

  it('reads the list of the new item when the input changes', async () => {
    await render();
    answer([backlink({ id: 4 })]);
    fixture.componentRef.setInput('itemId', 13);
    fixture.detectChanges();
    answer([], 'stories', 13);
    expect(query('kn-doc-backlinks-empty')).not.toBeNull();
  });
});
