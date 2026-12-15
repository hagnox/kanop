// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { EMPTY, Observable, of } from 'rxjs';
import { Project } from '../../model/project';
import { task } from '../backlog/testing';
import { ProjectContext } from '../project/project-context';
import { CommandOutcome, TaskCommands } from './task-commands';

const base = '/api/v1/projects/5/tasks/100';

describe('TaskCommands', () => {
  let commands: TaskCommands;
  let http: HttpTestingController;
  const confirm = vi.fn((): Observable<boolean> => of(true));
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  beforeEach(() => {
    confirm.mockClear();
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              board: {
                detail: {
                  taken: 'Took {{ ref }}',
                  copied: 'Copied {{ ref }}',
                  movedToStory: 'Moved {{ ref }} to {{ story }}',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiNotificationService, useValue: { open: notify } },
        { provide: TuiDialogService, useValue: { open: confirm } },
      ],
    });
    TestBed.inject(ProjectContext).set({ id: 5, pkey: 'KAN', myRoles: [] } as unknown as Project);
    commands = TestBed.inject(TaskCommands);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function outcome(request: Observable<CommandOutcome>): CommandOutcome[] {
    const seen: CommandOutcome[] = [];
    request.subscribe((value) => seen.push(value));
    return seen;
  }

  it('names a task by its project reference', () => {
    expect(commands.reference({ uid: 9 })).toBe('KAN-T9');
  });

  it('copies and names the copy in the message', () => {
    const seen = outcome(commands.run('copy', 5, task({ id: 100, uid: 4 })));
    http.expectOne({ method: 'POST', url: `${base}/copy` }).flush(task({ id: 101, uid: 9 }));
    expect(seen).toEqual([{ ok: true, value: expect.objectContaining({ id: 101 }), gone: false }]);
    expect(notify).toHaveBeenCalledWith('Copied KAN-T9', { appearance: 'positive' });
  });

  it('names the task it took in the message', () => {
    outcome(commands.run('take', 5, task({ id: 100, uid: 4 })));
    http.expectOne({ method: 'POST', url: `${base}/take` }).flush(task({ id: 100, uid: 4 }));
    expect(notify).toHaveBeenCalledWith('Took KAN-T4', { appearance: 'positive' });
  });

  it('sends nothing when the delete is not confirmed', () => {
    confirm.mockReturnValueOnce(EMPTY);
    const seen = outcome(commands.run('remove', 5, task({ id: 100, uid: 4, name: 'Wire it' })));
    expect(seen).toEqual([]);
    const [, options] = confirm.mock.calls[0] as unknown as [unknown, { label: string }];
    expect(options.label).toContain('board.detail.deleteTitle');
  });

  it('moves a task under the story picked in the dialog, the current one left out', () => {
    const moved = task({ id: 100, uid: 4, storyId: 7, sprintId: 21 });
    confirm.mockReturnValueOnce(
      of({ id: 42, uid: 12, name: 'Later', sprintId: null }) as unknown as Observable<boolean>,
    );
    const seen = outcome(commands.run('moveToStory', 5, moved));
    const [, options] = confirm.mock.calls[0] as unknown as [
      unknown,
      { data: { projectKey: string; task: { storyId: number } } },
    ];
    expect(options.data).toMatchObject({ projectKey: 'KAN', task: { storyId: 7 } });
    const req = http.expectOne({ method: 'PUT', url: `${base}/story` });
    expect(req.request.body).toEqual({ storyId: 42 });
    req.flush({ ...moved, storyId: 42, sprintId: null });
    expect(seen).toEqual([
      { ok: true, value: expect.objectContaining({ storyId: 42 }), gone: true },
    ]);
    expect(notify).toHaveBeenCalledWith('Moved KAN-T4 to KAN-12', { appearance: 'positive' });
  });

  it('moves nothing when the story picker is closed', () => {
    confirm.mockReturnValueOnce(EMPTY);
    expect(outcome(commands.run('moveToStory', 5, task({ id: 100 })))).toEqual([]);
  });

  it('says why an action failed and reports it as such', () => {
    const seen = outcome(commands.run('toggleBlocked', 5, task({ id: 100, blocked: false })));
    const req = http.expectOne(`${base}/blocked`);
    expect(req.request.body).toEqual({ blocked: true });
    req.flush({ code: 'TASK_DONE' }, { status: 409, statusText: 'Conflict' });
    expect(seen).toEqual([{ ok: false, gone: false }]);
    expect(notify).toHaveBeenCalledWith(expect.any(String), { appearance: 'negative' });
  });
});
