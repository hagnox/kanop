// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { DocTarget, spaceTarget } from '../../../../../core/docs/doc-target';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../../../core/events/testing';
import { ProjectContext } from '../../../../../core/project/project-context';
import { Comment } from '../../../../../model/comment';
import { docPage, docsProject } from '../../testing';
import { DocPageComments } from './doc-page-comments';
import { DocTreeStore } from '../../doc-tree-store';

const listUrl = (pageId: number) => `/api/v1/projects/5/doc-pages/${pageId}/comments`;

function comment(overrides: Partial<Comment> = {}): Comment {
  return {
    id: 1,
    targetType: 'DOC_PAGE',
    targetId: 1,
    body: 'Typo in step two',
    author: { id: 3, username: 'sh', firstName: 'Sam', lastName: 'Holder' },
    createdAt: '2026-11-20T10:00:00Z',
    editedAt: null,
    canEdit: true,
    canDelete: true,
    ...overrides,
  };
}

describe('DocPageComments', () => {
  let fixture: ComponentFixture<DocPageComments>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const store = { projectId: signal<number | null>(5), target: signal<DocTarget | null>(5) };

  const el = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function render(writable: boolean, comments: Comment[] = []): Promise<void> {
    fixture = TestBed.createComponent(DocPageComments);
    fixture.componentRef.setInput('page', docPage({ id: 1 }));
    fixture.componentRef.setInput('writable', writable);
    await fixture.whenStable();
    http.expectOne(listUrl(1)).flush(comments);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    events = new FakeEvents();
    store.projectId.set(5);
    store.target.set(5);
    await TestBed.configureTestingModule({
      imports: [
        DocPageComments,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: DocTreeStore, useValue: store },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).project.set(docsProject({ myRoles: ['STAKEHOLDER'] }));
  });

  afterEach(() => http.verify());

  it('lists the comments of the page with a composer for a reader who may comment', async () => {
    await render(true, [comment()]);
    expect(el('kn-doc-page-comments')).toBeTruthy();
    expect(el('kn-comment-1-body')?.textContent).toContain('Typo in step two');
    expect(el('kn-comment-thread-form')).toBeTruthy();
    expect(el('kn-comment-thread-readonly')).toBeNull();
  });

  it('is read only for a reader who may not comment', async () => {
    await render(false);
    expect(el('kn-comment-thread-empty')).toBeTruthy();
    expect(el('kn-comment-thread-form')).toBeNull();
    expect(el('kn-comment-thread-readonly')).toBeTruthy();
  });

  it('keeps the thread when the same page is read again and loads another page', async () => {
    await render(true, [comment()]);
    fixture.componentRef.setInput('page', docPage({ id: 1, version: 2, title: 'Renamed' }));
    await fixture.whenStable();
    http.expectNone(listUrl(1));
    expect(el('kn-comment-1')).toBeTruthy();

    fixture.componentRef.setInput('page', docPage({ id: 2 }));
    await fixture.whenStable();
    http.expectOne(listUrl(2)).flush([]);
    await fixture.whenStable();
    expect(el('kn-comment-1')).toBeNull();
  });

  it('shows the comments other readers post on this page only', async () => {
    await render(true);
    const posted = (id: number, targetType: Comment['targetType'], targetId: number) =>
      kanopEvent<Comment>('comment.created', {
        projectId: 5,
        id,
        item: comment({ id, targetType, targetId }),
        actorId: 3,
      });
    events.emit(posted(7, 'DOC_PAGE', 1));
    events.emit(posted(8, 'STORY', 1));
    events.emit(posted(9, 'DOC_PAGE', 2));
    await fixture.whenStable();
    expect(el('kn-comment-7')).toBeTruthy();
    expect(el('kn-comment-8')).toBeNull();
    expect(el('kn-comment-9')).toBeNull();
  });

  it('reads and posts the comments of a page of a documentation space', async () => {
    store.projectId.set(null);
    store.target.set(spaceTarget(3));
    fixture = TestBed.createComponent(DocPageComments);
    fixture.componentRef.setInput('page', docPage({ id: 1 }));
    fixture.componentRef.setInput('writable', true);
    await fixture.whenStable();
    http.expectOne('/api/v1/doc-spaces/3/doc-pages/1/comments').flush([]);
    await fixture.whenStable();

    events.emit(
      kanopEvent<Comment>('comment.created', {
        spaceId: 3,
        id: 7,
        item: comment({ id: 7 }),
        actorId: 3,
      }),
    );
    await fixture.whenStable();
    expect(el('kn-comment-7')).toBeTruthy();
  });
});
