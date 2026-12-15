// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiHintDirective, TuiHintHover, provideTaiga } from '@taiga-ui/core';
import { story } from '../../../../core/backlog/testing';
import { mountPortals, settlePortals } from '../../../../core/testing-root';
import { Story } from '../../../../model/backlog';
import { ClampHint } from '../../../../shared/clamp-hint/clamp-hint';
import { StoryTab } from '../../story-detail/story-detail';
import { BoardStoryAction, BoardStoryLane } from './board-story-lane';

describe('BoardStoryLane', () => {
  async function render(overrides: Partial<Story> = {}, actions: BoardStoryAction[] = []) {
    await TestBed.configureTestingModule({
      imports: [
        BoardStoryLane,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              storyNote: { effort: 'Effort {{value}}' },
              board: { story: { counter: '{{tab}}: {{count}}', menu: 'Story actions for {{id}}' } },
              details: {
                tabs: {
                  docs: 'Documentation',
                  comments: 'Comments',
                  tests: 'Tests',
                  tasks: 'Tasks',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(BoardStoryLane);
    fixture.componentRef.setInput('story', story({ uid: 7, ...overrides }));
    fixture.componentRef.setInput('label', 'KAN-7');
    fixture.componentRef.setInput('actions', actions);
    const opened: StoryTab[] = [];
    const run: BoardStoryAction[] = [];
    fixture.componentInstance.opened.subscribe((tab) => opened.push(tab));
    fixture.componentInstance.action.subscribe((action) => run.push(action));
    mountPortals();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const get = (part: string) =>
      host.querySelector<HTMLElement>(`[data-testid="kn-board-story-7-${part}"]`);
    return { fixture, host, get, opened, run };
  }

  it('shows the effort, the counters and the progress of a story in progress', async () => {
    const { get } = await render({
      state: 'IN_PROGRESS',
      effort: 5,
      docCount: 1,
      commentCount: 2,
      acceptanceTestCount: 3,
      testState: 'FAILED',
      taskCount: 4,
      doneTaskCount: 1,
    });
    expect(get('effort')?.textContent?.trim()).toBe('Effort 5');
    expect(get('docs')?.textContent?.trim()).toBe('1');
    expect(get('docs')?.getAttribute('aria-label')).toBe('Documentation: 1');
    expect(get('comments')?.textContent?.trim()).toBe('2');
    expect(get('comments')?.getAttribute('aria-label')).toBe('Comments: 2');
    expect(get('tests')?.textContent?.trim()).toBe('3');
    expect(get('tasks')?.textContent?.trim()).toBe('4');
    expect(get('test-state')?.dataset['state']).toBe('FAILED');
    const progress = get('progress')?.querySelector('progress');
    expect(progress?.value).toBe(1);
    expect(progress?.max).toBe(4);
    expect(get('progress')?.textContent).toContain('1/4');
  });

  it('shows "?" for an unestimated story and dims the empty counters', async () => {
    const { get } = await render({ state: 'PLANNED', effort: null });
    expect(get('effort')?.textContent?.trim()).toBe('Effort ?');
    expect(get('comments')?.textContent?.trim()).toBe('');
    expect(get('comments')?.classList).toContain('empty');
  });

  it('hides the test state and the progress before the story is started', async () => {
    const { get } = await render({
      state: 'PLANNED',
      acceptanceTestCount: 2,
      testState: 'TO_CHECK',
      taskCount: 2,
    });
    expect(get('test-state')).toBeNull();
    expect(get('progress')).toBeNull();
  });

  it('keeps the test state but not the progress of a done story', async () => {
    const { get } = await render({
      state: 'DONE',
      acceptanceTestCount: 1,
      testState: 'SUCCESS',
      taskCount: 2,
      doneTaskCount: 2,
    });
    expect(get('test-state')?.dataset['state']).toBe('SUCCESS');
    expect(get('progress')).toBeNull();
  });

  it('puts the cut story name in a hint when the lane gets the keyboard focus', async () => {
    const { fixture, get } = await render({ name: 'A story name too long for its lane' });
    const name = fixture.debugElement.query(By.directive(ClampHint));
    Object.defineProperty(name.nativeElement, 'scrollWidth', { value: 300 });
    Object.defineProperty(name.nativeElement, 'clientWidth', { value: 120 });
    get('open')?.dispatchEvent(new FocusEvent('focus'));
    expect(name.injector.get(TuiHintDirective).content()).toBe(
      'A story name too long for its lane',
    );
  });

  it('opens the details on the tab of the clicked counter', async () => {
    const { get, opened } = await render();
    get('open')?.click();
    get('docs')?.click();
    get('comments')?.click();
    get('tests')?.click();
    get('tasks')?.click();
    expect(opened).toEqual(['details', 'docs', 'comments', 'tests', 'tasks']);
  });

  it('closes the hint of the clicked counter when it opens the details', async () => {
    const { fixture, get } = await render();
    const counter = fixture.debugElement.query(By.css('[data-testid="kn-board-story-7-docs"]'));
    const close = vi.spyOn(counter.injector.get(TuiHintHover), 'close');
    get('docs')?.click();
    expect(close).toHaveBeenCalled();
  });

  it('offers Done or Undone as a shortcut button', async () => {
    const { get, run } = await render({ state: 'IN_PROGRESS' }, ['done', 'copy']);
    expect(get('undone')).toBeNull();
    get('done')?.click();
    expect(run).toEqual(['done']);
  });

  it('lists details then the given actions in the menu', async () => {
    const { fixture, get, run, opened } = await render({ state: 'IN_PROGRESS' }, [
      'done',
      'shiftToNext',
      'copyPermalink',
      'unplan',
    ]);
    expect(get('menu')?.getAttribute('aria-label')).toBe('Story actions for KAN-7');
    get('menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const entries = Array.from(
      document.querySelectorAll<HTMLElement>('[data-testid^="kn-board-story-7-menu-"]'),
    );
    expect(entries.map((entry) => entry.dataset['testid'])).toEqual([
      'kn-board-story-7-menu-details',
      'kn-board-story-7-menu-done',
      'kn-board-story-7-menu-shiftToNext',
      'kn-board-story-7-menu-copyPermalink',
      'kn-board-story-7-menu-unplan',
    ]);
    entries[2].click();
    entries[0].click();
    expect(run).toEqual(['shiftToNext']);
    expect(opened).toEqual(['details']);
  });
});
