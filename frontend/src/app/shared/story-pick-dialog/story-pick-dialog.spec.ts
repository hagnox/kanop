// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { AdminTestBed, byTestId, configureAdminTest } from '../../core/admin/testing';
import { Story } from '../../model/backlog';
import { StoryPickDialog } from './story-pick-dialog';

const story = (id: number, state: Story['state'], sprintId: number | null) =>
  ({ id, uid: id + 10, name: `Story ${id}`, state, sprintId }) as Story;

describe('StoryPickDialog', () => {
  let fixture: ComponentFixture<StoryPickDialog>;
  let bed: AdminTestBed;
  const completeWith = vi.fn();
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  beforeEach(() => setup(false));

  async function setup(kanban: boolean): Promise<void> {
    completeWith.mockClear();
    bed = await configureAdminTest(StoryPickDialog, [
      {
        provide: POLYMORPHEUS_CONTEXT,
        useValue: {
          completeWith,
          $implicit: { complete: vi.fn() },
          data: {
            projectId: 5,
            projectKey: 'KAN',
            kanban,
            task: { uid: 4, name: 'Card form', storyId: 1, sprintId: kanban ? null : 21 },
          },
        },
      },
    ]);
    fixture = TestBed.createComponent(StoryPickDialog);
    await fixture.whenStable();
  }

  afterEach(() => bed.http.verify());

  /** Answers the sprints request: S1 (id 21) to S3 (id 23), or a failure for null. */
  function loadSprints(
    sprints: { id: number; number: number }[] | null = [
      { id: 23, number: 3 },
      { id: 21, number: 1 },
      { id: 22, number: 2 },
    ],
  ): void {
    const request = bed.http.expectOne('/api/v1/projects/5/sprints');
    if (sprints === null) {
      request.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      request.flush(sprints);
    }
  }

  /** Answers the stories request: these stories, or a failure for null. */
  async function load(
    stories: Story[] | null = [
      story(1, 'IN_PROGRESS', 21),
      story(2, 'PLANNED', 22),
      story(3, 'DONE', 21),
      story(4, 'ACCEPTED', null),
      story(5, 'IN_PROGRESS', 21),
      story(6, 'PLANNED', 23),
      story(7, 'PLANNED', 22),
    ],
    sprints?: { id: number; number: number }[] | null,
  ): Promise<void> {
    loadSprints(sprints);
    const request = bed.http.expectOne('/api/v1/projects/5/stories');
    if (stories === null) {
      request.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      request.flush(stories);
    }
    await fixture.whenStable();
  }

  it('says it is loading, then that the stories could not be loaded', async () => {
    const dialog = fixture.componentInstance;
    expect(dialog['empty']()).toBe('common.loading');
    await load(null);
    expect(dialog['groups']()).toEqual([]);
    expect(dialog['empty']()).toBe('storyPick.loadFailed');
  });

  it('names the task and its story, and groups the open stories by where they are planned', async () => {
    await load();
    expect(el('kn-story-pick-task')?.textContent).toContain('Card form');
    expect(fixture.componentInstance['current']()?.id).toBe(1);
    const groups = fixture.componentInstance['groups']();
    expect(groups.map((group) => [group.label, group.stories.map((s) => s.id)])).toEqual([
      ['storyPick.thisSprint', [5]],
      ['storyPick.sprint', [2, 7]],
      ['storyPick.sprint', [6]],
      ['storyPick.backlog', [4]],
    ]);
    expect(groups.map((group) => group.params?.['number'])).toEqual([undefined, 2, 3, undefined]);
  });

  it('puts the other sprints under one heading when it cannot name them', async () => {
    await load(undefined, null);
    const groups = fixture.componentInstance['groups']();
    expect(groups.map((group) => [group.label, group.stories.map((s) => s.id)])).toEqual([
      ['storyPick.thisSprint', [5]],
      ['storyPick.otherSprints', [2, 6, 7]],
      ['storyPick.backlog', [4]],
    ]);
  });

  it('tells a search that matches nothing from a project without open story', async () => {
    await load();
    const dialog = fixture.componentInstance;
    dialog['query'].set('zzz');
    expect(dialog['groups']()).toEqual([]);
    expect(dialog['empty']()).toBe('storyPick.noMatch');
    dialog['query'].set('story 2');
    expect(dialog['groups']()[0].stories.map((s) => s.id)).toEqual([2]);
  });

  it('in a Kanban project, reads no sprints, groups the board then the sandbox and says a sandbox story takes the task off the board', async () => {
    TestBed.resetTestingModule();
    await setup(true);
    const request = bed.http.expectOne('/api/v1/projects/5/stories');
    request.flush([
      story(1, 'IN_PROGRESS', null),
      story(4, 'SUGGESTED', null),
      story(5, 'ACCEPTED', null),
      story(6, 'ESTIMATED', null),
      story(7, 'DONE', null),
    ]);
    await fixture.whenStable();
    bed.http.expectNone('/api/v1/projects/5/sprints');
    expect(
      fixture.componentInstance['groups']().map((group) => [
        group.label,
        group.stories.map((s) => s.id),
      ]),
    ).toEqual([
      ['storyPick.board', [5, 6]],
      ['storyPick.sandbox', [4]],
    ]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.note')?.textContent).toContain(
      'storyPick.leavesKanban',
    );
  });

  it('moves only once a story is picked, and closes with it', async () => {
    await load();
    const submit = el('kn-story-pick-submit-button') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fixture.componentInstance['control'].setValue(story(4, 'ACCEPTED', null));
    await fixture.whenStable();
    expect(submit.disabled).toBe(false);
    submit.click();
    expect(completeWith).toHaveBeenCalledWith(expect.objectContaining({ id: 4 }));
  });
});
