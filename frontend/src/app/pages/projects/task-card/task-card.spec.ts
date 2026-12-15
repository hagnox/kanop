// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { signal } from '@angular/core';
import { TUI_BREAKPOINT, provideTaiga } from '@taiga-ui/core';
import { boardColumns, feature, task } from '../../../core/backlog/testing';
import { Feature } from '../../../model/backlog';
import { NO_TASK_ACTIONS, TaskActions } from '../../../core/board/task-rules';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Task } from '../../../model/task';
import { TaskCard } from './task-card';

const columns = boardColumns();

const allowed: TaskActions = { ...NO_TASK_ACTIONS, changeState: true, rank: true };
const owner = { id: 3, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' };

describe('TaskCard', () => {
  let fixture: ComponentFixture<TaskCard>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);
  const portal = (testid: string): HTMLElement | null =>
    document.body.querySelector(`[data-testid="${testid}"]`);

  async function render(
    value: Task,
    actions: TaskActions,
    index = 0,
    count = 1,
    withFeature: Feature | null = null,
    phone = false,
  ) {
    await TestBed.configureTestingModule({
      imports: [
        TaskCard,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        ...(phone ? [{ provide: TUI_BREAKPOINT, useValue: signal('mobile') }] : []),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TaskCard);
    fixture.componentRef.setInput('task', value);
    fixture.componentRef.setInput('actions', actions);
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('count', count);
    fixture.componentRef.setInput('feature', withFeature);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput(
      'column',
      columns.find((column) => column.category === value.state) ?? null,
    );
    mountPortals();
    await fixture.whenStable();
  }

  it('shows a paperclip with the number of attached files', async () => {
    await render(task({ uid: 8, attachmentCount: 1 }), allowed);
    const counter = query('kn-task-card-8-attachments');
    expect(counter?.querySelector('tui-icon')?.getAttribute('icon')).toBe('@tui.paperclip');
    expect(counter?.textContent).toContain('details.counts.filesOne');
  });

  it('shows the type, name and remaining time on a neutral card banded with the feature', async () => {
    const auth = feature({ name: 'Authentication', color: '#3b82f6' });
    await render(
      task({ uid: 7, name: 'Wire it', estimation: 5, color: '#7a1f1f' }),
      allowed,
      0,
      1,
      auth,
    );
    expect(query('kn-task-card-7')?.textContent).toContain('Wire it');
    expect(query('kn-task-card-7-type')?.getAttribute('aria-label')).toBe('board.task.type.STORY');
    expect(query('kn-task-card-7-remaining')?.textContent).toContain('board.task.remainingValue');
    expect(query('kn-task-card-7')?.style.getPropertyValue('--kn-card-band')).toBe('#3b82f6');
    expect(query('kn-task-card-7-feature')?.textContent?.trim()).toBe('Authentication');
  });

  it('has no band nor chip for a story task without a feature', async () => {
    await render(task({ uid: 9, color: '#7a1f1f' }), allowed);
    expect(query('kn-task-card-9')?.style.getPropertyValue('--kn-card-band')).toBe('');
    expect(query('kn-task-card-9')?.classList).not.toContain('kn-card-banded');
    expect(query('kn-task-card-9-feature')).toBeNull();
  });

  it('shows an urgent task colour as its own colour, without a band', async () => {
    await render(task({ uid: 10, type: 'URGENT', storyId: null, color: '#7a1f1f' }), allowed);
    expect(query('kn-task-card-10')?.style.getPropertyValue('--kn-card-own')).toBe('#7a1f1f');
    expect(query('kn-task-card-10')?.classList).toContain('kn-card-owned');
    expect(query('kn-task-card-10')?.classList).not.toContain('kn-card-banded');
  });

  it('fills a story task with its own colour and keeps the feature chip', async () => {
    await render(
      task({ uid: 13, color: '#22C55E' }),
      allowed,
      0,
      1,
      feature({ name: 'Checkout', color: '#3b82f6' }),
    );
    const card = query('kn-task-card-13')!;
    expect(card.classList).toContain('kn-card-owned');
    expect(card.style.getPropertyValue('--kn-card-own')).toBe('#22c55e');
    expect(card.style.getPropertyValue('--kn-note-fg')).toBe('#000000');
    expect(query('kn-task-card-13-feature')?.textContent?.trim()).toBe('Checkout');
  });

  it('shows a yellow task like any other colour', async () => {
    await render(task({ uid: 14, color: '#FFCC01' }), allowed);
    expect(query('kn-task-card-14')?.classList).toContain('kn-card-owned');
    expect(query('kn-task-card-14')?.style.getPropertyValue('--kn-card-own')).toBe('#ffcc01');
  });

  it('stays neutral for a task without a colour', async () => {
    await render(task({ uid: 15, type: 'RECURRENT', storyId: null, color: null }), allowed);
    expect(query('kn-task-card-15')?.classList).not.toContain('kn-card-owned');
    expect(query('kn-task-card-15')?.classList).not.toContain('kn-card-banded');
  });

  it('hides the remaining time of a done task', async () => {
    await render(task({ uid: 11, state: 'DONE', estimation: 0 }), allowed);
    expect(query('kn-task-card-11-remaining')).toBeNull();
    expect(query('kn-task-card-11-unassigned')).toBeTruthy();
  });

  it('keeps hostile content in its slots: long name, many long tags, long feature', async () => {
    const name = `${'N'.repeat(40)} ${'w'.repeat(60)}`;
    const tags = ['t'.repeat(30), 'u'.repeat(30), 'v'.repeat(30), 'extra'];
    await render(task({ uid: 12, name, tags }), allowed, 0, 1, feature({ name: 'F'.repeat(80) }));
    const card = query('kn-task-card-12') as HTMLElement;
    expect(card.querySelector('.name')?.hasAttribute('knclamphint')).toBe(true);
    expect(card.querySelectorAll('[data-testid="kn-note-tag"]').length).toBe(3);
    expect(query('kn-task-card-12-feature')?.querySelector('[tuihintoverflow]')).toBeTruthy();
  });

  it('distinguishes assigned and unassigned tasks', async () => {
    await render(task({ uid: 7, responsible: owner }), allowed);
    expect(query('kn-task-card-7-responsible')).toBeTruthy();
    expect(query('kn-task-card-7-unassigned')).toBeNull();
    TestBed.resetTestingModule();
    await render(task({ uid: 8, responsible: null }), allowed);
    expect(query('kn-task-card-8-unassigned')).toBeTruthy();
  });

  it('flags a blocked task with a labelled corner badge', async () => {
    await render(task({ uid: 7, blocked: true }), allowed);
    expect(query('kn-task-card-7-blocked')?.getAttribute('aria-label')).toBe('board.task.blocked');
    TestBed.resetTestingModule();
    await render(task({ uid: 8, blocked: false }), allowed);
    expect(query('kn-task-card-8-blocked')).toBeNull();
  });

  it('flags an urgent task only', async () => {
    await render(task({ uid: 7, type: 'URGENT' }), allowed);
    expect(query('kn-task-card-7-urgent')?.getAttribute('aria-label')).toBe('board.task.urgent');
    TestBed.resetTestingModule();
    await render(task({ uid: 8, type: 'STORY' }), allowed);
    expect(query('kn-task-card-8-urgent')).toBeNull();
  });

  it('lights up the selected task', async () => {
    await render(task({ uid: 7 }), allowed);
    expect(query('kn-task-card-7')?.classList).not.toContain('selected');
    fixture.componentRef.setInput('selected', true);
    await fixture.whenStable();
    expect(query('kn-task-card-7')?.classList).toContain('selected');
  });

  it('hides the menu when nothing can be done', async () => {
    await render(task({ uid: 7 }), NO_TASK_ACTIONS);
    expect(query('kn-task-card-7-menu')).toBeNull();
  });

  it('emits open when the card is clicked', async () => {
    const value = task({ uid: 7 });
    await render(value, allowed);
    const opened: Task[] = [];
    fixture.componentInstance.open.subscribe((t) => opened.push(t));
    query('kn-task-card-7-open')?.click();
    expect(opened).toEqual([value]);
  });

  it('opens the menu, moves to another column and closes', async () => {
    await render(task({ uid: 7, state: 'TODO' }), allowed, 0, 2);
    const moves: string[] = [];
    fixture.componentInstance.moveTo.subscribe((column) => moves.push(column.category));
    expect(portal('kn-task-card-7-move-DONE')).toBeNull();
    query('kn-task-card-7-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(portal('kn-task-card-7-move-TODO')).toBeNull();
    expect(portal('kn-task-card-7-up')).toBeNull();
    expect(portal('kn-task-card-7-down')).toBeTruthy();
    portal('kn-task-card-7-move-DONE')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(moves).toEqual(['DONE']);
    expect(portal('kn-task-card-7-move-DONE')).toBeNull();
  });

  it('offers the task actions as in legacy, delete last on its own, and emits the one picked', async () => {
    const all: TaskActions = {
      ...allowed,
      take: true,
      copy: true,
      turnIntoStory: true,
      block: true,
      remove: true,
    };
    await render(task({ uid: 7, state: 'TODO' }), all, 0, 2);
    const picked: string[] = [];
    fixture.componentInstance.command.subscribe((command) => picked.push(command));
    query('kn-task-card-7-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const items = ['take', 'copy', 'turnIntoStory', 'toggleBlocked', 'down', 'remove'].map((id) =>
      portal(`kn-task-card-7-${id}`)!,
    );
    items.reduce((previous, item) => {
      expect(
        previous.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      return item;
    });
    expect(portal('kn-task-card-7-toggleBlocked')?.textContent).toContain('board.detail.block');
    expect(portal('kn-task-card-7-release')).toBeNull();
    const remove = portal('kn-task-card-7-remove')!;
    expect(remove.classList).toContain('kn-destructive');
    expect(remove.closest('tui-opt-group')?.querySelectorAll('[tuiOption]')).toHaveLength(1);
    remove.click();
    await fixture.whenStable();
    await settlePortals();
    expect(picked).toEqual(['remove']);
    expect(portal('kn-task-card-7-remove')).toBeNull();
  });

  it('offers release and unblock on a blocked task someone holds, with no move', async () => {
    await render(task({ uid: 7, blocked: true, responsible: owner }), {
      ...NO_TASK_ACTIONS,
      release: true,
      block: true,
    });
    const picked: string[] = [];
    fixture.componentInstance.command.subscribe((command) => picked.push(command));
    query('kn-task-card-7-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(portal('kn-task-card-7-take')).toBeNull();
    expect(portal('kn-task-card-7-toggleBlocked')?.textContent).toContain('board.detail.unblock');
    portal('kn-task-card-7-release')?.click();
    expect(picked).toEqual(['release']);
  });

  it('emits a rank move from the menu', async () => {
    await render(task({ uid: 7 }), allowed, 1, 2);
    const shifts: number[] = [];
    fixture.componentInstance.moveRank.subscribe((direction) => shifts.push(direction));
    query('kn-task-card-7-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(portal('kn-task-card-7-down')).toBeNull();
    portal('kn-task-card-7-up')?.click();
    await fixture.whenStable();
    expect(shifts).toEqual([-1]);
  });

  it('lists Move up and down first, in their own group, before the move targets', async () => {
    await render(task({ uid: 7, state: 'TODO' }), allowed, 1, 3);
    query('kn-task-card-7-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const order = ['up', 'down', 'move-DONE'].map((id) => portal(`kn-task-card-7-${id}`)!);
    const [up, down, done] = order;
    expect(up.compareDocumentPosition(down) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(down.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(up.closest('tui-opt-group')).toBe(down.closest('tui-opt-group'));
    expect(up.closest('tui-opt-group')).not.toBe(done.closest('tui-opt-group'));
  });

  it('on a phone, opens each move list in the menu with a way back', async () => {
    await render(task({ uid: 7, state: 'TODO' }), allowed, 0, 2, null, true);
    fixture.componentRef.setInput('rowTargets', [
      { key: 'story-12', label: 'Checkout', storyDone: false },
    ]);
    const moves: string[] = [];
    fixture.componentInstance.moveTo.subscribe((column) => moves.push(column.category));
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
      await settlePortals();
    };
    query('kn-task-card-7-menu')?.click();
    await settle();
    expect(portal('kn-task-card-7-move-DONE')).toBeNull();
    expect(portal('kn-task-card-7-move-row-story-12')).toBeNull();
    expect(portal('kn-task-card-7-down')).toBeTruthy();

    portal('kn-task-card-7-rows')?.click();
    await settle();
    expect(portal('kn-task-card-7-move-row-story-12')).toBeTruthy();
    expect(portal('kn-task-card-7-down')).toBeNull();
    expect(document.activeElement).toBe(portal('kn-task-card-7-back'));

    portal('kn-task-card-7-back')?.click();
    await settle();
    expect(document.activeElement).toBe(portal('kn-task-card-7-rows'));
    portal('kn-task-card-7-columns')?.click();
    await settle();
    portal('kn-task-card-7-move-DONE')?.click();
    await settle();
    expect(moves).toEqual(['DONE']);

    query('kn-task-card-7-menu')?.click();
    await settle();
    expect(portal('kn-task-card-7-columns')).toBeTruthy();
  });

  it('keeps long story and lane names on one line with the full text in a hint, also on keyboard focus', async () => {
    await render(task({ uid: 7, state: 'TODO' }), allowed);
    fixture.componentRef.setInput('rowTargets', [
      { key: 'story-12', label: `HOSTILE-8 ${'long '.repeat(30)}`, storyDone: false },
    ]);
    await fixture.whenStable();
    query('kn-task-card-7-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const option = portal('kn-task-card-7-move-row-story-12')!;
    const name = option.querySelector('.option')!;
    expect(name.hasAttribute('knClampHint')).toBe(true);
  });

  it('gives the menu its own slot on the top row and holds hostile content', async () => {
    const name = `${'N'.repeat(40)} ${'w'.repeat(40)}`;
    await render(
      task({
        uid: 7,
        name,
        estimation: 1000,
        tags: ['a'.repeat(30), 'b'.repeat(30), 'c'.repeat(30)],
      }),
      allowed,
    );
    const card = query('kn-task-card-7') as HTMLElement;
    expect(card.querySelector('.top [data-testid="kn-task-card-7-menu"]')).toBeTruthy();
    expect(card.querySelector('.name')?.textContent).toBe(name);
    expect(card.querySelector('.name')?.hasAttribute('knclamphint')).toBe(true);
    expect(card.querySelectorAll('[data-testid="kn-note-tag"]').length).toBe(3);
  });
});
