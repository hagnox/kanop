// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { task } from '../../../core/backlog/testing';
import { TaskCreateData, TaskCreateDialog } from './task-create-dialog';

describe('TaskCreateDialog', () => {
  let fixture: ComponentFixture<TaskCreateDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const notify = vi.fn(() => of(undefined));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;

  async function start(data: TaskCreateData) {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        TaskCreateDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { completeWith, $implicit: { complete: vi.fn() }, data },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TaskCreateDialog);
    await fixture.whenStable();
  }

  async function type(name: string) {
    const input = el('kn-task-create-name-input');
    input.value = name;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('does not call the API while the name is empty', async () => {
    await start({ projectId: 5, sprintId: 21, storyId: 10, type: null });
    el('kn-task-create-submit-button').click();
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/stories/10/tasks');
    expect(el('kn-task-create-name-error')).toBeTruthy();
  });

  it('creates a task under a story', async () => {
    await start({ projectId: 5, sprintId: 21, storyId: 10, type: null });
    await type('Write tests');
    expect((el('kn-task-create-color-swatch-none') as HTMLInputElement).checked).toBe(true);
    el('kn-task-create-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/stories/10/tasks');
    expect(req.request.body.name).toBe('Write tests');
    expect(req.request.body.type).toBeUndefined();
    expect(req.request.body.color).toBeNull();
    req.flush(task({ id: 99 }));
    expect(completeWith).toHaveBeenCalled();
  });

  it('creates a typed task at sprint level', async () => {
    await start({ projectId: 5, sprintId: 21, storyId: null, type: 'RECURRENT' });
    await type('Daily');
    el('kn-task-create-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/sprints/21/tasks');
    expect(req.request.body.type).toBe('RECURRENT');
    req.flush(task({ id: 98, storyId: null, type: 'RECURRENT' }));
    expect(completeWith).toHaveBeenCalled();
  });

  it('notifies the translated error and stays open on failure', async () => {
    await start({ projectId: 5, sprintId: 21, storyId: 10, type: null });
    await type('Write tests');
    expect((el('kn-task-create-color-swatch-none') as HTMLInputElement).checked).toBe(true);
    el('kn-task-create-submit-button').click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/stories/10/tasks')
      .flush({ code: 'STORY_DONE' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalled();
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('sends the swatch picked in the palette', async () => {
    await start({ projectId: 5, sprintId: 21, storyId: 10, type: null });
    await type('Write tests');
    el('kn-task-create-color-swatch-purple').click();
    await fixture.whenStable();
    expect((el('kn-task-create-color-swatch-purple') as HTMLInputElement).checked).toBe(true);
    el('kn-task-create-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/stories/10/tasks');
    expect(req.request.body.color).toBe('#a855f7');
    req.flush(task({ id: 97 }));
  });
});
