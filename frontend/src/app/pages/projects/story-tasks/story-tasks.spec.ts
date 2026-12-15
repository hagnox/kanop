// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { storyTemplate, task } from '../../../core/backlog/testing';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { Task } from '../../../model/task';
import { StoryTasks } from './story-tasks';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';

describe('StoryTasks', () => {
  let fixture: ComponentFixture<StoryTasks>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const list = '/api/v1/projects/5/stories/10/tasks';
  const templates = '/api/v1/projects/5/story-templates';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        StoryTasks,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { details: { tasks: { empty: 'None', emptyEditable: 'None yet, add one' } } },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function member(type: 'SCRUM' | 'KANBAN', roles: Project['myRoles']): void {
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    TestBed.inject(ProjectContext).set({
      id: 5,
      type,
      archived: false,
      owned: false,
      myRoles: roles,
    } as Project);
  }

  async function render(
    tasks: Task[],
    inputs: { storyState?: string; sprintState?: string | null; templateId?: number } = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(StoryTasks);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    fixture.componentRef.setInput('storyState', inputs.storyState ?? 'ACCEPTED');
    fixture.componentRef.setInput('sprintState', inputs.sprintState ?? null);
    fixture.componentRef.setInput('templateId', inputs.templateId ?? null);
    await fixture.whenStable();
    expect(query('kn-story-tasks-loading') ?? query('kn-story-tasks-list')).toBeTruthy();
    http.expectOne(list).flush(tasks);
    await fixture.whenStable();
  }

  it('follows the tasks of the story changed elsewhere, by state then rank', async () => {
    await render([task({ id: 1, uid: 4, rank: 1 }), task({ id: 2, uid: 5, rank: 2 })]);
    const rows = () =>
      Array.from(
        query('kn-story-tasks-list')?.querySelectorAll<HTMLElement>(':scope > li') ?? [],
        (row) => row.dataset['testid'],
      );
    const emit = async (type: string, id: number, item: Task | null) => {
      events.emit(kanopEvent<Task>(type, { projectId: 5, id, item, actorId: 3 }));
      await fixture.whenStable();
    };
    await emit('task.moved', 1, task({ id: 1, uid: 4, rank: 1, state: 'IN_PROGRESS' }));
    expect(rows()).toEqual(['kn-story-task-5', 'kn-story-task-4']);
    await emit('task.created', 3, task({ id: 3, uid: 6, rank: 3 }));
    await emit('task.created', 7, task({ id: 7, uid: 9, storyId: 11 }));
    expect(rows()).toEqual(['kn-story-task-5', 'kn-story-task-6', 'kn-story-task-4']);
    await emit('task.moved', 2, task({ id: 2, uid: 5, storyId: 12 }));
    await emit('task.deleted', 3, null);
    expect(rows()).toEqual(['kn-story-task-4']);
    events.emit(kanopEvent('reset'));
    await fixture.whenStable();
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    expect(query('kn-story-tasks-empty')).toBeTruthy();
  });

  it('lets the newest of two overlapping reads win', async () => {
    await render([task({ id: 1, uid: 4 })]);
    fixture.componentInstance.reload();
    fixture.componentInstance.reload();
    await fixture.whenStable();
    const [older, newer] = http.match(list);
    expect(older.cancelled).toBe(true);
    newer.flush([task({ id: 2, uid: 5 })]);
    await fixture.whenStable();
    expect(query('kn-story-task-5')).toBeTruthy();
    expect(query('kn-story-task-4')).toBeNull();
  });

  it('lists the tasks of the story', async () => {
    await render([task({ id: 1, uid: 4, name: 'Write API' })]);
    expect(query('kn-story-task-4')?.textContent).toContain('Write API');
  });

  it('flags a blocked task and shows the responsible as an avatar', async () => {
    await render([task({ id: 1, uid: 4, blocked: true }), task({ id: 2, uid: 5, blocked: false })]);
    expect(query('kn-story-task-4-blocked')).toBeTruthy();
    expect(query('kn-story-task-5-blocked')).toBeNull();
    expect(query('kn-story-task-4-responsible')).toBeTruthy();
  });

  it('marks a task with its own colour, yellow included, and none without one', async () => {
    await render([
      task({ id: 1, uid: 4, color: '#22c55e' }),
      task({ id: 2, uid: 5, color: '#ffcc01' }),
      task({ id: 3, uid: 6, color: null }),
    ]);
    const mark = (uid: number) =>
      query(`kn-story-task-${uid}`)?.querySelector('[data-testid="kn-own-color-mark"]') as
        HTMLElement | null | undefined;
    expect(mark(4)?.style.background).toBe('rgb(34, 197, 94)');
    expect(mark(5)?.style.background).toBe('rgb(255, 204, 1)');
    expect(mark(6)).toBeNull();
    expect(query('kn-story-task-5')?.querySelector('kn-own-color-mark')).toBeTruthy();
  });

  it('shows an empty state without tasks', async () => {
    await render([]);
    expect(query('kn-story-tasks-empty')?.textContent).toContain('None');
    expect(query('kn-story-tasks-create-open')).toBeNull();
  });

  it('opens a task from its row', async () => {
    await render([task({ id: 1, uid: 4 })]);
    const opened = vi.fn();
    fixture.componentInstance.opened.subscribe(opened);
    query('kn-story-task-4-open')!.click();
    expect(opened).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  describe('creating tasks', () => {
    it('creates a task inline and reloads the list in place', async () => {
      member('SCRUM', ['TEAM_MEMBER']);
      await render([]);
      http.expectOne(templates).flush([]);
      await fixture.whenStable();
      expect(query('kn-story-tasks-empty')?.textContent).toContain('add one');
      const changed = vi.fn();
      fixture.componentInstance.changed.subscribe(changed);

      query('kn-story-tasks-create-open')!.click();
      await fixture.whenStable();
      const name = query<HTMLInputElement>('kn-story-tasks-create-name-input')!;
      name.value = 'Write API';
      name.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      query<HTMLFormElement>('kn-story-tasks-create-form')!.dispatchEvent(new Event('submit'));

      const request = http.expectOne(list);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(expect.objectContaining({ name: 'Write API' }));
      request.flush(task({ id: 3, uid: 7, name: 'Write API' }));
      http.expectOne(list).flush([task({ id: 3, uid: 7, name: 'Write API' })]);
      await fixture.whenStable();
      expect(query('kn-story-tasks-loading')).toBeNull();
      expect(query('kn-story-task-7')).toBeTruthy();
      expect(changed).toHaveBeenCalled();
    });

    it('works in a Kanban project, without a sprint', async () => {
      member('KANBAN', ['TEAM_MEMBER']);
      await render([], { storyState: 'IN_PROGRESS', sprintState: null });
      http.expectOne(templates).flush([]);
      await fixture.whenStable();
      expect(query('kn-story-tasks-create-open')).toBeTruthy();
    });

    it('is not offered on a done story, in a done sprint or to a stakeholder', async () => {
      member('SCRUM', ['TEAM_MEMBER']);
      await render([], { storyState: 'DONE' });
      expect(query('kn-story-tasks-create-open')).toBeNull();
      fixture.destroy();

      await render([], { storyState: 'IN_PROGRESS', sprintState: 'DONE' });
      expect(query('kn-story-tasks-create-open')).toBeNull();
      fixture.destroy();

      member('SCRUM', ['STAKEHOLDER']);
      await render([]);
      expect(query('kn-story-tasks-create-open')).toBeNull();
      expect(query('kn-story-tasks-generate')).toBeNull();
    });

    it('generates tasks from the story template', async () => {
      member('SCRUM', ['SCRUM_MASTER']);
      await render([], { templateId: 8 });
      http.expectOne(templates).flush([storyTemplate({ id: 8 })]);
      await fixture.whenStable();
      expect(query('kn-story-tasks-generate')).toBeTruthy();
      query<HTMLButtonElement>('kn-story-tasks-generate-button')!.click();
      http
        .expectOne('/api/v1/projects/5/stories/10/apply-template')
        .flush({ created: [task({ id: 3, uid: 7 })], skipped: ['Review'] });
      http.expectOne(list).flush([task({ id: 3, uid: 7 })]);
      await fixture.whenStable();
      expect(query('kn-story-task-7')).toBeTruthy();
    });
  });

  describe('in a Kanban project', () => {
    async function kanban(roles: Project['myRoles']): Promise<void> {
      member('KANBAN', roles);
      await render([
        task({ id: 1, uid: 4, state: 'TODO' }),
        task({ id: 2, uid: 5, state: 'DONE' }),
      ]);
      if (roles.includes('TEAM_MEMBER')) {
        http.expectOne(templates).flush([]);
        await fixture.whenStable();
      }
    }

    it('moves a task to its next state without a sprint, in place', async () => {
      await kanban(['TEAM_MEMBER']);
      expect(query('kn-story-task-5-advance')).toBeNull();
      query('kn-story-task-4-advance')!.click();
      const request = http.expectOne('/api/v1/projects/5/tasks/1/state');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ state: 'IN_PROGRESS' });
      request.flush(task({ id: 1, state: 'IN_PROGRESS' }));
      await fixture.whenStable();
      expect(query('kn-story-tasks-loading')).toBeNull();
      http
        .expectOne(list)
        .flush([
          task({ id: 1, uid: 4, state: 'IN_PROGRESS' }),
          task({ id: 2, uid: 5, state: 'DONE' }),
        ]);
      await fixture.whenStable();
      expect(query('kn-story-task-4-advance')).toBeTruthy();
    });

    it('keeps the focus on the next move of the task', async () => {
      await kanban(['TEAM_MEMBER']);
      query('kn-story-task-4-advance')!.click();
      http.expectOne('/api/v1/projects/5/tasks/1/state').flush(task({ id: 1 }));
      http.expectOne(list).flush([task({ id: 1, uid: 4, state: 'IN_PROGRESS' })]);
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      expect(document.activeElement?.getAttribute('data-testid')).toBe('kn-story-task-4-advance');
    });

    it('offers nothing to a stakeholder', async () => {
      await kanban(['STAKEHOLDER']);
      expect(query('kn-story-task-4-advance')).toBeNull();
    });
  });

  it('does not offer to move tasks in a Scrum project', async () => {
    member('SCRUM', ['STAKEHOLDER']);
    await render([task({ id: 1, uid: 4 })]);
    expect(query('kn-story-task-4-advance')).toBeNull();
  });
});
