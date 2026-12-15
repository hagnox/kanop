// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { task } from '../../core/backlog/testing';
import { ProjectSummary } from '../../model/project';
import { DailyTasks, MyProjectTasks } from '../../model/task';
import { MyTasks } from './my-tasks';

const groups: MyProjectTasks[] = [
  {
    projectId: 1,
    projectKey: 'KAN',
    projectName: 'Kanop',
    projectType: 'SCRUM',
    archived: false,
    tasks: [
      task({ id: 7, uid: 3, name: 'Write form', state: 'IN_PROGRESS', sprintId: 4, storyId: 2 }),
      task({ id: 8, uid: 4, name: 'Check form', state: 'TODO', blocked: true, sprintId: 4 }),
    ],
  },
  {
    projectId: 2,
    projectKey: 'OPS',
    projectName: 'Operations',
    projectType: 'SCRUM',
    archived: true,
    tasks: [task({ id: 9, uid: 1, name: 'Patch', sprintId: 6, storyId: null, type: 'URGENT' })],
  },
];

const kanop: ProjectSummary = {
  id: 1,
  pkey: 'KAN',
  name: 'Kanop',
  privateProject: true,
  archived: false,
  type: 'SCRUM',
  myRoles: ['TEAM_MEMBER'],
  team: { id: 1, name: 'Team' },
};

describe('MyTasks', () => {
  let fixture: ComponentFixture<MyTasks>;
  let http: HttpTestingController;

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        MyTasks,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MyTasks);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lists my open tasks by project, each linking to the task on its board', async () => {
    http.expectOne('/api/v1/me/tasks').flush(groups);
    await fixture.whenStable();
    expect(el('kn-my-tasks-project-KAN')?.textContent).toContain('Kanop');
    const open = el('kn-my-tasks-task-7-open') as HTMLAnchorElement;
    expect(open.textContent?.trim()).toBe('Write form');
    expect(open.getAttribute('href')).toBe('/projects/KAN/board?task=7');
    expect(el('kn-my-tasks-task-8-blocked')).not.toBeNull();
    expect(el('kn-my-tasks-project-OPS')?.textContent).toContain('myTasks.archived');
  });

  it('says when there is nothing to do', async () => {
    http.expectOne('/api/v1/me/tasks').flush([]);
    await fixture.whenStable();
    expect(el('kn-my-tasks-empty')).not.toBeNull();
  });

  it('shows the daily meeting of the first project, by section', async () => {
    http.expectOne('/api/v1/me/tasks').flush(groups);
    await fixture.whenStable();
    el('kn-my-tasks-daily-tab')!.click();
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/v1/projects' && r.params.get('scope') === 'mine')
      .flush([kanop]);
    fixture.detectChanges();
    const daily: DailyTasks = {
      sprintId: 4,
      days: 1,
      inProgress: [task({ id: 7, name: 'Write form', state: 'IN_PROGRESS', sprintId: 4 })],
      blocked: [],
      done: [],
      todo: [task({ id: 8, name: 'Check form', sprintId: 4 })],
    };
    http
      .expectOne((r) => r.url === '/api/v1/projects/1/daily-tasks' && r.params.get('days') === '1')
      .flush(daily);
    await fixture.whenStable();
    expect(el('kn-my-tasks-daily-inProgress')?.textContent).toContain('Write form');
    expect(el('kn-my-tasks-daily-blocked')?.textContent).toContain('myTasks.daily.none');
    expect(el('kn-my-tasks-daily-todo')?.textContent).toContain('Check form');
  });

  it('drops the answer of a number of days already left', async () => {
    http.expectOne('/api/v1/me/tasks').flush(groups);
    await fixture.whenStable();
    el('kn-my-tasks-daily-tab')!.click();
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/v1/projects' && r.params.get('scope') === 'mine')
      .flush([kanop]);
    fixture.detectChanges();
    const first = http.expectOne((r) => r.params.get('days') === '1');
    fixture.componentInstance['days'].set(7);
    fixture.detectChanges();
    expect(first.cancelled).toBe(true);
    http
      .expectOne((r) => r.params.get('days') === '7')
      .flush({ sprintId: 4, days: 7, inProgress: [], blocked: [], done: [], todo: [] });
    await fixture.whenStable();
    expect(el('kn-my-tasks-daily-inProgress')?.textContent).toContain('myTasks.daily.none');
  });

  it('says when the project has no sprint in progress', async () => {
    http.expectOne('/api/v1/me/tasks').flush([]);
    await fixture.whenStable();
    el('kn-my-tasks-daily-tab')!.click();
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/v1/projects' && r.params.get('scope') === 'mine')
      .flush([kanop]);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/v1/projects/1/daily-tasks')
      .flush({
        sprintId: null,
        days: 1,
        inProgress: [],
        blocked: [],
        done: [],
        todo: [],
      });
    await fixture.whenStable();
    expect(el('kn-my-tasks-daily-no-sprint')).not.toBeNull();
  });
});
