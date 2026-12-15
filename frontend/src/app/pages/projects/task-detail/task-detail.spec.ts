// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { story, task } from '../../../core/backlog/testing';
import { TaskScope } from '../../../core/board/task-rules';
import { ProjectContext } from '../../../core/project/project-context';
import { Project, ProjectRole } from '../../../model/project';
import { TaskDetail } from './task-detail';
import { By } from '@angular/platform-browser';
import { CommentThread } from '../../../shared/comment-thread/comment-thread';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { repository } from '../../../core/scm/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { Task } from '../../../model/task';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { LinkToast } from '../../../shared/link-toast/link-toast';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

const user = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin: false };
const base = '/api/v1/projects/5/tasks/100';
const me = { id: 1, username: 'u', firstName: 'U', lastName: 'U' };
const running: TaskScope = { sprintState: 'IN_PROGRESS', storyState: 'IN_PROGRESS' };

function project(roles: ProjectRole[]): Project {
  return {
    id: 5,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: roles,
    owned: false,
    team: { id: 1, name: 'Team' },
  };
}

describe('TaskDetail', () => {
  let fixture: ComponentFixture<TaskDetail>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const confirm = vi.fn(() => of(true));
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function start(roles: ProjectRole[], scope: TaskScope = running, archived = false) {
    events = new FakeEvents();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        TaskDetail,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiNotificationService, useValue: { open: notify } },
        { provide: TuiDialogService, useValue: { open: confirm } },
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set(user);
    TestBed.inject(ProjectContext).set({ ...project(roles), archived });
    fixture = TestBed.createComponent(TaskDetail);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('taskId', 100);
    fixture.componentRef.setInput('scope', scope);
    await fixture.whenStable();
  }

  async function loaded(value = task({ id: 100, uid: 4, creator: me })) {
    http.expectOne(base).flush(value);
    await fixture.whenStable();
  }

  /** An entry of the "…" menu, which opens in the Taiga portal. */
  async function moreItem(testid: string): Promise<HTMLElement | null> {
    mountPortals();
    query('kn-task-detail-more-button')?.click();
    await settlePortals();
    return document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  }

  async function type(testid: string, value: string) {
    const input = query(testid) as HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    http.verify();
  });

  it('shows a skeleton, then the task with its actions for a team member', async () => {
    await start(['TEAM_MEMBER']);
    expect(query('kn-task-detail-loading')).toBeTruthy();
    await loaded();
    expect(query('kn-task-detail-uid')?.textContent).toBe('KAN-T4');
    expect(query('kn-task-detail-take-button')).toBeTruthy();
    expect(query('kn-task-detail-block-button')).toBeTruthy();
    expect(query('kn-task-detail-remaining-button')).toBeTruthy();
    expect(query('kn-task-detail-more-button')).toBeTruthy();
    expect(query('kn-task-detail-save-button')).toBeTruthy();
    expect(query('kn-task-detail-release-button')).toBeNull();
  });

  it('keeps the remaining time inside the Details tab, after the tags like legacy', async () => {
    await start(['TEAM_MEMBER']);
    await loaded();
    const panel = query('kn-task-detail-tab-panel-details')!;
    expect(panel.contains(query('kn-task-detail-remaining-input'))).toBe(true);
    expect(panel.contains(query('kn-task-detail-remaining-button'))).toBe(true);
    const tags = query('kn-task-detail-tags-input')!;
    const remaining = query('kn-task-detail-remaining-input')!;
    expect(tags.compareDocumentPosition(remaining) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides every write action for a stakeholder', async () => {
    await start(['STAKEHOLDER']);
    await loaded();
    expect(query('kn-task-detail-workflow')).toBeNull();
    expect(query('kn-task-detail-save-button')).toBeNull();
    expect(query('kn-task-detail-readonly')?.hasAttribute('tuiNotification')).toBe(true);
    expect(query('kn-task-detail-remaining-button')).toBeNull();
  });

  it('explains why the task is read only', async () => {
    await start(['STAKEHOLDER']);
    await loaded();
    expect(query('kn-task-detail-readonly')?.textContent).toContain('board.detail.readOnly');
    expect(query('kn-task-detail-readonly')?.getAttribute('data-appearance')).toBe('info');
  });

  it('names the archived project as the read-only reason', async () => {
    await start(['TEAM_MEMBER'], running, true);
    await loaded();
    expect(query('kn-task-detail-readonly')?.textContent).toContain('common.archivedReadOnly');
    expect(query('kn-task-detail-readonly')?.getAttribute('data-appearance')).toBe('warning');
  });

  it('names the done sprint as the read-only reason', async () => {
    await start(['TEAM_MEMBER'], { sprintState: 'DONE', storyState: 'DONE' });
    await loaded();
    expect(query('kn-task-detail-readonly')?.textContent).toContain(
      'board.detail.readOnlySprintDone',
    );
  });

  it('keeps focus in the drawer on the button that replaces the clicked one', async () => {
    await start(['TEAM_MEMBER']);
    document.body.appendChild(fixture.nativeElement);
    await loaded();
    query('kn-task-detail-take-button')?.focus();
    query('kn-task-detail-take-button')?.click();
    http
      .expectOne(`${base}/take`)
      .flush(
        task({ id: 100, responsible: { id: 1, username: 'u', firstName: 'U', lastName: 'U' } }),
      );
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(query('kn-task-detail-release-button'));

    query('kn-task-detail-block-button')?.click();
    http.expectOne(`${base}/blocked`).flush(task({ id: 100, blocked: true }));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(query('kn-task-detail-block-button'));
    fixture.nativeElement.remove();
  });

  it('shows read-only text fields, not disabled ones, with a labelled remaining time', async () => {
    await start(['STAKEHOLDER']);
    await loaded(task({ id: 100, estimation: 3, notes: 'n' }));
    const name = query('kn-task-detail-name-input') as HTMLTextAreaElement;
    expect(name.readOnly).toBe(true);
    expect(name.disabled).toBe(false);
    expect((query('kn-task-detail-notes-input') as HTMLTextAreaElement).readOnly).toBe(true);
    const remaining = query('kn-task-detail-remaining-value') as HTMLInputElement;
    expect(remaining.readOnly).toBe(true);
    expect(remaining.getAttribute('postfix')).toBe(' h');
    expect(remaining.closest('tui-textfield')?.textContent).toContain('board.detail.remaining');
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    http.expectNone(base);
  });

  it('shows the parent story key and name under the title', async () => {
    await start(['TEAM_MEMBER']);
    expect(query('kn-task-detail-story')).toBeNull();
    fixture.componentRef.setInput('story', story({ id: 10, uid: 3, name: 'Login page' }));
    await loaded();
    expect(query('kn-task-detail-story')?.textContent).toContain('board.detail.story');
  });

  it('shows the repository of a task generated with one', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4, creator: me, repositoryId: 8 }));
    http
      .expectOne('/api/v1/projects/5/scm/repositories')
      .flush([repository({ id: 8, fullPath: 'acme/platform/backend' })]);
    await fixture.whenStable();
    expect(query('kn-task-detail-repository')?.textContent).toContain('acme/platform/backend');
  });

  it('asks for no repository when the task has none', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4, creator: me, repositoryId: null }));
    http.expectNone('/api/v1/projects/5/scm/repositories');
    expect(query('kn-task-detail-repository')).toBeNull();
  });

  it('has a Development tab that loads the task development links when opened', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4, creator: me }));
    expect(query('kn-task-detail-tab-development')).toBeTruthy();
    http.expectNone('/api/v1/projects/5/scm/tasks/100/dev-links');
    fixture.componentInstance.tab.set('development');
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/scm/tasks/100/dev-links').flush([]);
    await fixture.whenStable();
    expect(query('kn-dev-links-empty-reference')?.textContent).toContain('KAN-T4');
  });

  it('closes at once when nothing changed', async () => {
    confirm.mockClear();
    await start(['TEAM_MEMBER']);
    await loaded();
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    query('kn-task-detail-close-button')?.click();
    query('kn-task-detail')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(confirm).not.toHaveBeenCalled();
    expect(closed).toBe(2);
  });

  it('asks before discarding unsaved changes on close and Escape', async () => {
    confirm.mockClear();
    await start(['TEAM_MEMBER']);
    await loaded();
    await type('kn-task-detail-description-input', 'Draft');
    expect(fixture.componentInstance.canClose()).toBe(false);
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    query('kn-task-detail-close-button')?.click();
    const [, options] = confirm.mock.calls[0] as unknown as [
      unknown,
      { label: string; data: { yes: string; no: string; appearance: string } },
    ];
    expect(options.label).toBe('common.discardTitle');
    expect(options.data.yes).toBe('common.discard');
    expect(options.data.no).toBe('common.keepEditing');
    expect(options.data.appearance).toBe('primary-destructive');
    expect(closed).toBe(1);
    confirm.mockReturnValueOnce(of(false));
    query('kn-task-detail')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(closed).toBe(1);
  });

  it('shows release instead of take for the responsible', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(
      task({ id: 100, responsible: { id: 1, username: 'u', firstName: 'U', lastName: 'U' } }),
    );
    expect(query('kn-task-detail-release-button')?.getAttribute('data-icon-start')).toBeTruthy();
    expect(query('kn-task-detail-take-button')).toBeNull();
  });

  it('shows the not found state', async () => {
    await start(['TEAM_MEMBER']);
    http.expectOne(base).flush({ code: 'TASK_NOT_FOUND' }, { status: 404, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-task-detail-not-found')).toBeTruthy();
  });

  it('shows an error with retry', async () => {
    await start(['TEAM_MEMBER']);
    http.expectOne(base).flush({}, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-task-detail-error')).toBeTruthy();
    query('kn-task-detail-retry-button')?.click();
    await fixture.whenStable();
    await loaded();
    expect(query('kn-task-detail-error')).toBeNull();
  });

  it('takes the task and notifies the board', async () => {
    await start(['TEAM_MEMBER']);
    await loaded();
    let changes = 0;
    fixture.componentInstance.changed.subscribe(() => changes++);
    query('kn-task-detail-take-button')?.click();
    const req = http.expectOne(`${base}/take`);
    req.flush(
      task({ id: 100, responsible: { id: 1, username: 'u', firstName: 'U', lastName: 'U' } }),
    );
    await fixture.whenStable();
    expect(changes).toBe(1);
    expect(query('kn-task-detail-release-button')).toBeTruthy();
  });

  it('closes only once a running action answered, so the board hears of the change first', async () => {
    await start(['TEAM_MEMBER']);
    await loaded();
    const events: string[] = [];
    fixture.componentInstance.changed.subscribe(() => events.push('changed'));
    fixture.componentInstance.closed.subscribe(() => events.push('closed'));
    query('kn-task-detail-take-button')?.click();
    const req = http.expectOne(`${base}/take`);
    await fixture.whenStable();

    query('kn-task-detail')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(events).toEqual([]);

    req.flush(
      task({ id: 100, responsible: { id: 1, username: 'u', firstName: 'U', lastName: 'U' } }),
    );
    await fixture.whenStable();
    expect(events).toEqual(['changed', 'closed']);
  });

  it('blocks the task', async () => {
    await start(['TEAM_MEMBER']);
    await loaded();
    query('kn-task-detail-block-button')?.click();
    const req = http.expectOne(`${base}/blocked`);
    expect(req.request.body).toEqual({ blocked: true });
    req.flush(task({ id: 100, blocked: true }));
    await fixture.whenStable();
    expect(query('kn-task-detail-blocked')).toBeTruthy();
  });

  it('updates the remaining time through the dedicated endpoint', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, estimation: 4 }));
    fixture.componentInstance['remainingDraft'].set(2);
    await fixture.whenStable();
    query('kn-task-detail-remaining-button')?.click();
    const req = http.expectOne(`${base}/estimation`);
    expect(req.request.body).toEqual({ estimation: 2 });
    req.flush(task({ id: 100, estimation: 2 }));
    await fixture.whenStable();
  });

  it('saves the fields keeping the current estimation', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, name: 'Old', estimation: 4 }));
    const input = query('kn-task-detail-name-input') as HTMLInputElement;
    input.value = 'New';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    query('kn-task-detail-save-button')?.click();
    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({ name: 'New', estimation: 4 });
    req.flush(task({ id: 100, name: 'New' }));
  });

  it('asks before saving the task over a pending comment edit', async () => {
    confirm.mockClear();
    await start(['TEAM_MEMBER']);
    await loaded();
    const own = {
      id: 1,
      targetType: 'TASK' as const,
      targetId: 100,
      body: 'Note',
      author: { id: 1, username: 'u', firstName: 'U', lastName: 'U' },
      createdAt: new Date().toISOString(),
      editedAt: null,
      canEdit: true,
      canDelete: true,
    };
    http.expectOne('/api/v1/projects/5/tasks/100/comments').flush([own]);
    await fixture.whenStable();
    fixture.debugElement.query(By.directive(CommentThread)).componentInstance['startEdit'](own);
    await fixture.whenStable();
    await type('kn-comment-1-edit-input', 'Changed');
    query('kn-task-detail-save-button')?.click();
    expect(confirm).toHaveBeenCalledTimes(1);
    await fixture.whenStable();
    expect(query('kn-comment-1-edit-input')).toBeNull();
    http.expectOne({ method: 'PUT', url: base }).flush(task({ id: 100 }));
  });

  it('asks a named confirmation before deleting', async () => {
    confirm.mockClear();
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4, name: 'Wire it', creator: me }));
    let deleted = 0;
    fixture.componentInstance.deleted.subscribe(() => deleted++);
    (await moreItem('kn-task-detail-delete-button'))?.click();
    expect(confirm).toHaveBeenCalled();
    const [, options] = confirm.mock.calls[0] as unknown as [
      unknown,
      { label: string; data: { yes: string } },
    ];
    expect(options.label).toContain('board.detail.deleteTitle');
    expect(options.data.yes).toBe('common.delete');
    const req = http.expectOne(base);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    expect(deleted).toBe(1);
  });

  it('copies the task and opens the copy', async () => {
    await start(['TEAM_MEMBER']);
    await loaded();
    let changes = 0;
    let copied: number | undefined;
    fixture.componentInstance.changed.subscribe(() => changes++);
    fixture.componentInstance.copied.subscribe((copy) => (copied = copy.id));
    (await moreItem('kn-task-detail-copy-button'))?.click();
    const req = http.expectOne(`${base}/copy`);
    expect(req.request.method).toBe('POST');
    req.flush(task({ id: 101, uid: 9 }));
    expect(changes).toBe(1);
    expect(copied).toBe(101);
  });

  it('asks before turning the task into a story, then leaves the board', async () => {
    confirm.mockClear();
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4, name: 'Wire it', creator: me }));
    let deleted = 0;
    fixture.componentInstance.deleted.subscribe(() => deleted++);
    (await moreItem('kn-task-detail-turn-story-button'))?.click();
    const [, options] = confirm.mock.calls[0] as unknown as [
      unknown,
      { label: string; data: { yes: string } },
    ];
    expect(options.label).toContain('board.detail.turnIntoStoryTitle');
    expect(options.data.yes).toBe('board.detail.turnIntoStory');
    const req = http.expectOne(`${base}/turn-into-story`);
    expect(req.request.method).toBe('POST');
    req.flush({ id: 30, uid: 12 });
    expect(deleted).toBe(1);
    // The new story is out of the board's sight: the message links to it.
    const [content, toast] = notify.mock.calls.at(-1) as [unknown, { data: unknown }];
    expect(content).toBeInstanceOf(PolymorpheusComponent);
    expect((content as PolymorpheusComponent<unknown>).component).toBe(LinkToast);
    expect(toast.data).toMatchObject({
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: { story: 30 },
    });
  });

  it('offers no turn into story to a team member who neither holds nor created the task', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4 }));
    expect(await moreItem('kn-task-detail-copy-button')).toBeTruthy();
    expect(document.querySelector('[data-testid="kn-task-detail-turn-story-button"]')).toBeNull();
  });

  it('gives the remaining time an hour postfix and leaves an uncoloured task on "None"', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, color: null }));
    const remaining = query('kn-task-detail-remaining-input') as HTMLInputElement;
    expect(remaining.closest('tui-textfield')?.classList).toContain('remaining');
    expect(query('kn-task-detail-color')?.querySelector('.label')?.textContent).not.toContain('*');
    expect((query('kn-task-detail-color-swatch-none') as HTMLInputElement).checked).toBe(true);
  });

  it('clears the colour by picking "None"', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, color: '#ffcc01' }));
    expect(query('kn-task-detail-color-other')?.getAttribute('aria-label')).toBe(
      'common.otherColorCurrent',
    );
    query('kn-task-detail-color-swatch-none')?.click();
    await fixture.whenStable();
    query('kn-task-detail-save-button')?.click();
    const req = http.expectOne(base);
    expect(req.request.body).toMatchObject({ color: null });
    req.flush(task({ id: 100, color: null }));
  });

  it('shows the task reference and name in the header and a primary save in the footer', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, uid: 4, name: 'Wire it', creator: me }));
    expect(query('kn-task-detail-name')?.textContent).toBe('Wire it');
    expect(query('kn-task-detail-name')?.closest('h2')?.textContent).toContain('KAN-T4');
    const save = query('kn-task-detail-save-button')!;
    expect(save.getAttribute('data-appearance')).toBe('primary');
    expect(save.closest('footer')?.classList).toContain('actions');
    expect(query('kn-task-detail-remaining-button')?.getAttribute('data-size')).toBe('s');
  });

  it('submits the name with Enter from the auto-sized text area', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, name: 'Old', estimation: 4 }));
    const input = query('kn-task-detail-name-input') as HTMLTextAreaElement;
    expect(input.tagName).toBe('TEXTAREA');
    input.value = 'Renamed';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const req = http.expectOne(base);
    expect(req.request.body).toMatchObject({ name: 'Renamed' });
    req.flush(task({ id: 100, name: 'Renamed' }));
  });

  it('saves a color picked from the palette', async () => {
    await start(['TEAM_MEMBER']);
    await loaded(task({ id: 100, color: '#3b82f6' }));
    query('kn-task-detail-color-swatch-orange')?.click();
    await fixture.whenStable();
    query('kn-task-detail-save-button')?.click();
    const req = http.expectOne(base);
    expect(req.request.body).toMatchObject({ color: '#f97316' });
    req.flush(task({ id: 100, color: '#f97316' }));
  });

  it('shows the colour name and a named swatch without the palette when read only', async () => {
    await start(['STAKEHOLDER']);
    await loaded(task({ id: 100, color: '#3b82f6', description: null, notes: null }));
    const color = query('kn-task-detail-color-value') as HTMLInputElement;
    expect(color.value).toBe('common.colorNames.blue');
    expect(color.value).not.toContain('#');
    expect(color.readOnly).toBe(true);
    expect(color.disabled).toBe(false);
    const swatch = query('kn-task-detail-color-swatch')!;
    expect(swatch.getAttribute('role')).toBe('img');
    expect(swatch.getAttribute('aria-label')).toBe('common.colorNames.blue');
    expect(query('kn-task-detail-color-palette')).toBeNull();
    expect(query('kn-task-detail-description-input')).toBeNull();
    expect(query('kn-task-detail-notes-input')).toBeNull();
  });

  it('shows "None" without a swatch for a read-only task without a colour', async () => {
    await start(['STAKEHOLDER']);
    await loaded(task({ id: 100, color: null, description: null, notes: null }));
    expect((query('kn-task-detail-color-value') as HTMLInputElement).value).toBe('common.noColor');
    expect(query('kn-task-detail-color-swatch')).toBeNull();
  });

  it('names a custom read-only colour by its code on the swatch only', async () => {
    await start(['STAKEHOLDER']);
    await loaded(task({ id: 100, color: '#123456', description: null, notes: null }));
    expect((query('kn-task-detail-color-value') as HTMLInputElement).value).toBe('');
    expect(query('kn-task-detail-color-swatch')?.getAttribute('aria-label')).toBe(
      'common.customColor',
    );
  });

  it('gives the remaining time button an icon', async () => {
    await start(['TEAM_MEMBER']);
    await loaded();
    expect(query('kn-task-detail-remaining-button')?.getAttribute('data-icon-start')).toBeTruthy();
  });

  it('returns focus to the element that opened it', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    await start(['TEAM_MEMBER']);
    await loaded();
    query('kn-task-detail-close-button')?.focus();
    fixture.destroy();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('ends with the comment thread of the task and guards a typed comment', async () => {
    await start(['STAKEHOLDER']);
    await loaded();
    http.expectOne('/api/v1/projects/5/tasks/100/comments').flush([]);
    await fixture.whenStable();
    expect(fixture.componentInstance.canClose()).toBe(true);
    await type('kn-comment-thread-input', 'Draft');
    expect(fixture.componentInstance.canClose()).toBe(false);
  });

  describe('changes made elsewhere', () => {
    const mine = () => task({ id: 100, uid: 4, creator: me, estimation: 5 });
    async function changed(item: Task) {
      events.emit(kanopEvent<Task>('task.updated', { projectId: 5, id: 100, item, actorId: 2 }));
      await fixture.whenStable();
    }
    const value = (testid: string) => (query(testid) as HTMLInputElement).value;

    it('refreshes a clean task, keeps typed text and remaining time with a notice', async () => {
      await start(['TEAM_MEMBER']);
      await loaded(mine());
      await changed({ ...mine(), name: 'Renamed', estimation: 3 });
      expect(value('kn-task-detail-name-input')).toBe('Renamed');
      expect(query('kn-task-detail-remote-change')).toBeNull();

      await type('kn-task-detail-name-input', 'My draft');
      await changed({ ...mine(), name: 'Theirs', estimation: 3, blocked: true });
      http.expectOne('/api/v1/projects/5/members').flush([]);
      await fixture.whenStable();
      expect(value('kn-task-detail-name-input')).toBe('My draft');
      expect(query('kn-task-detail-remote-change-text')?.textContent).toContain(
        'live.changedElsewhere',
      );
      expect(query('kn-task-detail-blocked')).toBeTruthy();
      query('kn-task-detail-remote-change-reload')!.click();
      await fixture.whenStable();
      expect(value('kn-task-detail-name-input')).toBe('Theirs');
      expect(query('kn-task-detail-remote-change')).toBeNull();
    });

    it('keeps a typed remaining time and refreshes the clean form around it', async () => {
      await start(['TEAM_MEMBER']);
      await loaded(mine());
      const remaining = fixture.componentInstance as unknown as {
        remainingDraft: { (): number | null; set(value: number): void };
      };
      remaining.remainingDraft.set(2);
      await changed({ ...mine(), name: 'Theirs' });
      expect(value('kn-task-detail-name-input')).toBe('Theirs');
      expect(remaining.remainingDraft()).toBe(2);
      expect(query('kn-task-detail-remote-change')).toBeNull();

      await changed({ ...mine(), name: 'Theirs', estimation: 1 });
      http.expectOne('/api/v1/projects/5/members').flush([]);
      await fixture.whenStable();
      expect(remaining.remainingDraft()).toBe(2);
      expect(query('kn-task-detail-remote-change')).toBeTruthy();
    });

    it('closes with a notice when the task is deleted elsewhere', async () => {
      await start(['TEAM_MEMBER']);
      await loaded(mine());
      const deleted = vi.fn();
      fixture.componentInstance.deleted.subscribe(deleted);
      events.emit(kanopEvent('task.deleted', { projectId: 5, id: 100, actorId: null }));
      await fixture.whenStable();
      expect(deleted).toHaveBeenCalledOnce();
      expect(notify).toHaveBeenCalledWith('live.deleted', { appearance: 'warning' });
    });
  });
});
