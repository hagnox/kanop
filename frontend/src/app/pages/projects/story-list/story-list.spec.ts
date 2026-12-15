// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { feature, story } from '../../../core/backlog/testing';
import { Story } from '../../../model/backlog';
import { StoryList, StoryMove } from './story-list';

describe('StoryList', () => {
  let fixture: ComponentFixture<StoryList>;
  const moves: StoryMove[] = [];

  const el = (): HTMLElement => fixture.nativeElement;
  const query = (testid: string): HTMLElement | null =>
    el().querySelector(`[data-testid="${testid}"]`);

  async function render(stories: Story[], inputs: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(StoryList);
    fixture.componentRef.setInput('stories', stories);
    fixture.componentRef.setInput('pkey', 'KAN');
    fixture.componentRef.setInput('bucket', 'BACKLOG');
    fixture.componentRef.setInput('features', [feature()]);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    moves.length = 0;
    fixture.componentInstance.move.subscribe((move) => moves.push(move));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        StoryList,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  it('renders a sticky note per story in rank order', async () => {
    await render([
      story({ id: 1, uid: 4, name: 'First', state: 'ACCEPTED', featureId: 3, effort: 5 }),
      story({ id: 2, uid: 7, name: 'Second', testState: 'FAILED', acceptanceTestCount: 1 }),
    ]);
    const rows = el().querySelectorAll('li');
    expect(rows.length).toBe(2);
    expect(query('kn-story-row-4-open')?.getAttribute('aria-label')).toBe('KAN-4 First');
    expect(query('kn-story-row-4')?.textContent).toContain('Authentication');
    expect(query('kn-story-row-7')?.querySelector('[data-state="FAILED"]')).toBeTruthy();
  });

  it('filters by a tag clicked on a note instead of opening the story', async () => {
    await render([story({ id: 1, uid: 1, tags: ['Java'] })]);
    const tags: string[] = [];
    const opened: Story[] = [];
    fixture.componentInstance.tag.subscribe((tag) => tags.push(tag));
    fixture.componentInstance.open.subscribe((item) => opened.push(item));
    (el().querySelector('[data-tag="Java"]') as HTMLElement).click();
    expect(tags).toEqual(['Java']);
    expect(opened).toEqual([]);
    (query('kn-story-row-1-open') as HTMLButtonElement).click();
    expect(opened.length).toBe(1);
  });

  it('emits a toggle on Ctrl click and a range on Shift click', async () => {
    await render([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })], { selectedIds: [2] });
    const modes: string[] = [];
    fixture.componentInstance.select.subscribe((event) => modes.push(event.mode));
    const open = query('kn-story-row-1-open')!;
    open.dispatchEvent(new MouseEvent('click', { ctrlKey: true, bubbles: true }));
    open.dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    expect(modes).toEqual(['toggle', 'range']);
    expect(query('kn-story-row-2')?.querySelector('kn-story-note.selected')).toBeTruthy();
  });

  it('shows the empty state with the create action when allowed', async () => {
    await render([], { canCreate: true });
    expect(query('kn-story-list-BACKLOG-empty')).toBeTruthy();
    expect(query('kn-story-list-empty-create-button')).toBeTruthy();
  });

  it('offers the first story only when the project has none', async () => {
    await render([], { canCreate: true });
    expect(query('kn-story-list-empty-create-button')?.textContent).toContain(
      'backlog.empty.createStory',
    );
    fixture.componentRef.setInput('firstStory', false);
    await fixture.whenStable();
    expect(query('kn-story-list-empty-create-button')?.textContent).toContain(
      'backlog.empty.createAnotherStory',
    );
  });

  it('hides the create action when not allowed', async () => {
    await render([], { canCreate: false });
    expect(query('kn-story-list-empty-create-button')).toBeNull();
  });

  it('hides reorder controls for non product owners', async () => {
    await render([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })]);
    expect(query('kn-story-row-1-up')).toBeNull();
    expect(query('kn-story-row-1-handle')).toBeNull();
  });

  it('emits a move and announces it from the keyboard buttons', async () => {
    await render([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })], { canReorder: true });
    expect((query('kn-story-row-1-up') as HTMLButtonElement).disabled).toBe(true);
    (query('kn-story-row-1-down') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(moves.map((m) => [m.story.id, m.index])).toEqual([[1, 1]]);
    expect(moves[0].focus).toEqual([
      'kn-story-row-1-up',
      'kn-story-row-1-down',
      'kn-story-row-1-open',
    ]);
    expect(query('kn-story-list-announcer')?.textContent).toContain('backlog.announce.moved');
  });

  it('points the move buttons up and down in a list, sideways in a grid', async () => {
    const stories = [story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 })];
    await render(stories, { canReorder: true, mode: 'list' });
    expect(query('kn-story-row-1-up')?.outerHTML).toContain('chevron-up');
    expect(query('kn-story-row-1-down')?.outerHTML).toContain('chevron-down');
    await render(stories, { canReorder: true, mode: 'small' });
    expect(query('kn-story-row-1-up')?.outerHTML).toContain('chevron-left');
    expect(query('kn-story-row-1-down')?.outerHTML).toContain('chevron-right');
  });

  it('makes the whole note the drag source for the product owner', async () => {
    await render([story({ id: 1, uid: 4 })], { canReorder: true });
    expect(query('kn-story-row-4-handle')?.tagName).toBe('KN-STORY-NOTE');
    expect(query('kn-story-row-4')?.classList).not.toContain('cdk-drag-disabled');
  });

  it('asks to keep focus on the move button that stays enabled', async () => {
    await render([story({ id: 1, uid: 1 }), story({ id: 2, uid: 2 }), story({ id: 3, uid: 3 })], {
      canReorder: true,
    });
    (query('kn-story-row-2-up') as HTMLButtonElement).click();
    (query('kn-story-row-2-down') as HTMLButtonElement).click();
    expect(moves.map((m) => m.focus?.[0])).toEqual(['kn-story-row-2-down', 'kn-story-row-2-up']);
  });
});
