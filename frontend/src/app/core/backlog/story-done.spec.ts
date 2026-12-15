// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { story } from './testing';
import { confirmStoryDone, storyDoneImpact } from './story-done';

describe('story done confirm', () => {
  const transloco = {
    translate: (key: string, params?: Record<string, string>) =>
      params ? `${key} ${JSON.stringify(params)}` : key,
    getActiveLang: () => 'en',
  } as unknown as TranslocoService;

  function dialogs(answer: boolean) {
    const open = vi.fn((..._args: unknown[]): Observable<boolean> => of(answer));
    return { open, service: { open } as unknown as TuiDialogService };
  }

  function run(answer: boolean, overrides: Parameters<typeof story>[0]) {
    const { open, service } = dialogs(answer);
    const emitted: boolean[] = [];
    confirmStoryDone(service, transloco, story(overrides), 'KAN-4').subscribe((value) =>
      emitted.push(value),
    );
    return { open, emitted };
  }

  it('counts open tasks and pending tests like legacy', () => {
    expect(storyDoneImpact(story({ taskCount: 3, doneTaskCount: 1 }))).toEqual({
      testsPending: false,
      openTasks: 2,
    });
    expect(
      storyDoneImpact(story({ acceptanceTestCount: 2, testState: 'TO_CHECK' })).testsPending,
    ).toBe(true);
    expect(
      storyDoneImpact(story({ acceptanceTestCount: 2, testState: 'SUCCESS' })).testsPending,
    ).toBe(false);
    expect(storyDoneImpact(story({ acceptanceTestCount: 0, testState: 'NO_TEST' }))).toEqual({
      testsPending: false,
      openTasks: 0,
    });
  });

  it('goes on without a dialog when every task is done and every test passed', () => {
    const { open, emitted } = run(true, {
      taskCount: 2,
      doneTaskCount: 2,
      acceptanceTestCount: 1,
      testState: 'SUCCESS',
    });
    expect(open).not.toHaveBeenCalled();
    expect(emitted).toEqual([true]);
  });

  it('asks when tasks are open even without remaining time', () => {
    const { open, emitted } = run(true, { taskCount: 2, doneTaskCount: 0, remainingTime: 0 });
    expect(open).toHaveBeenCalledTimes(1);
    const options = open.mock.calls[0][1] as { label: string; data: { content: string } };
    expect(options.label).toContain('backlog.detail.markDoneTitle');
    expect(options.data.content).toContain('backlog.detail.markDoneTasksAllOther');
    expect(options.data.content).toContain('\\"total\\":\\"2\\"');
    expect(options.data.content).not.toContain('backlog.detail.markDoneTests');
    expect(emitted).toEqual([true]);
  });

  it('joins both messages when tasks and tests are open', () => {
    const { open } = run(true, {
      taskCount: 1,
      doneTaskCount: 0,
      acceptanceTestCount: 1,
      testState: 'FAILED',
    });
    const content = (open.mock.calls[0][1] as { data: { content: string } }).data.content;
    expect(content).toContain('backlog.detail.markDoneTests');
    expect(content).toContain('backlog.detail.markDoneTasksAllOne');
  });

  it('counts the open tasks when some are done', () => {
    const { open } = run(true, { taskCount: 3, doneTaskCount: 1 });
    const content = (open.mock.calls[0][1] as { data: { content: string } }).data.content;
    expect(content).toContain('backlog.detail.markDoneTasksSomeOther');
    expect(content).toContain('\\"open\\":\\"2\\"');
  });

  it('emits nothing when the user cancels', () => {
    const { open, emitted } = run(false, { taskCount: 1, doneTaskCount: 0 });
    expect(open).toHaveBeenCalledTimes(1);
    expect(emitted).toEqual([]);
  });
});
