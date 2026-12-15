// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideRouter } from '@angular/router';
import { provideTaiga } from '@taiga-ui/core';
import { sprint, story } from '../../../core/backlog/testing';
import { SprintActions } from '../../../core/planning/planning-rules';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Sprint } from '../../../model/planning';
import { SprintColumn } from './sprint-column';

const none: SprintActions = {
  edit: false,
  delete: false,
  activate: false,
  close: false,
  reopen: false,
  autoPlan: false,
  unplanAll: false,
};

describe('SprintColumn', () => {
  let fixture: ComponentFixture<SprintColumn>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(s: Sprint, actions: SprintActions, canPlan = true) {
    await TestBed.configureTestingModule({
      imports: [
        SprintColumn,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([]), provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(SprintColumn);
    fixture.componentRef.setInput('sprint', s);
    fixture.componentRef.setInput('actions', actions);
    fixture.componentRef.setInput('pkey', 'KAN');
    fixture.componentRef.setInput('canPlan', canPlan);
    fixture.componentRef.setInput('stories', [
      story({ id: 40, uid: 4, state: s.state === 'DONE' ? 'DONE' : 'IN_PROGRESS' }),
    ]);
    mountPortals();
    await fixture.whenStable();
  }

  it('shows the state, planned effort and stories of a waiting sprint', async () => {
    await render(sprint({ capacity: 5, plannedEffort: 5 }), { ...none, activate: true });
    expect(query('kn-sprint-21-state')?.textContent).toContain('planning.state.WAIT');
    expect(query('kn-sprint-21-capacity')?.textContent).toContain('planning.sprints.planned');
    expect(query('kn-sprint-21-progress')).toBeNull();
    expect(query('kn-sprint-21-velocity')).toBeNull();
    expect(query('kn-sprint-21-remaining')).toBeNull();
    expect(query('kn-sprint-21-activate')).toBeTruthy();
    expect(query('kn-sprint-21-close')).toBeNull();
    expect(query('kn-plan-story-4-done')).toBeNull();
  });

  it('shows remaining time, close and done buttons when in progress', async () => {
    await render(sprint({ state: 'IN_PROGRESS', remainingTime: 12, initialRemainingTime: 20 }), {
      ...none,
      close: true,
    });
    expect(query('kn-sprint-21-remaining')?.textContent).toContain('planning.sprints.remaining');
    expect(query('kn-sprint-21-remaining')?.textContent).not.toContain('remainingOnly');
    expect(query('kn-sprint-21-days-left')).toBeTruthy();
    expect(query('kn-sprint-21-close')).toBeTruthy();
    query('kn-plan-story-4-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(document.body.querySelector('[data-testid="kn-plan-story-4-done"]')).toBeTruthy();
  });

  it('shows capacity against planned effort once the sprint is started', async () => {
    await render(sprint({ state: 'IN_PROGRESS', capacity: 13, plannedEffort: 8 }), none);
    expect(query('kn-sprint-21-capacity')?.textContent).toContain('planning.sprints.capacity');
    expect(query('kn-sprint-21-progress')).toBeTruthy();
  });

  it('shows the remaining time without baseline when none was recorded', async () => {
    await render(
      sprint({ state: 'IN_PROGRESS', remainingTime: 10, initialRemainingTime: 0 }),
      none,
    );
    expect(query('kn-sprint-21-remaining')?.textContent).toContain(
      'planning.sprints.remainingOnly',
    );
  });

  it('uses the done empty text for a done sprint without story', async () => {
    await render(sprint({ state: 'DONE' }), none);
    fixture.componentRef.setInput('stories', []);
    await fixture.whenStable();
    expect(query('kn-sprint-21-stories-list-empty')?.textContent).toContain(
      'planning.sprints.emptyDone',
    );
  });

  it('does not invite to drag without the planning role', async () => {
    await render(sprint(), none, false);
    fixture.componentRef.setInput('stories', []);
    await fixture.whenStable();
    expect(query('kn-sprint-21-stories-list-empty')?.textContent).toContain(
      'planning.sprints.emptyReadOnly',
    );
  });

  it('offers close as the primary action, like legacy "Stop the sprint"', async () => {
    await render(sprint({ state: 'IN_PROGRESS' }), { ...none, close: true });
    expect(query('kn-sprint-21-close')?.getAttribute('data-appearance')).toBe('primary');
  });

  it('shows the velocity, reopen and undone when done', async () => {
    await render(sprint({ state: 'DONE', velocity: 13 }), { ...none, reopen: true });
    expect(query('kn-sprint-21-velocity')).toBeTruthy();
    expect(query('kn-sprint-21-reopen')).toBeTruthy();
    expect(query('kn-plan-story-4-done')).toBeNull();
    expect(query('kn-plan-story-4-handle')).toBeNull();
  });

  it('shows no action and no handle without the planning role', async () => {
    await render(sprint({ state: 'IN_PROGRESS' }), none, false);
    expect(query('kn-sprint-21-close')).toBeNull();
    expect(query('kn-plan-story-4-done')).toBeNull();
    expect(query('kn-plan-story-4-handle')).toBeNull();
  });

  it('emits transitions', async () => {
    const s = sprint();
    await render(s, { ...none, activate: true });
    const activated: Sprint[] = [];
    fixture.componentInstance.activate.subscribe((value) => activated.push(value));
    query('kn-sprint-21-activate')?.click();
    expect(activated).toEqual([s]);
  });

  it('opens the row menu, runs an item and closes it', async () => {
    const waiting = sprint();
    await render(waiting, { ...none, edit: true, delete: true });
    const edited: Sprint[] = [];
    fixture.componentInstance.edit.subscribe((s) => edited.push(s));
    expect(document.body.querySelector('[data-testid="kn-sprint-21-edit"]')).toBeNull();
    query('kn-sprint-21-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const item = document.body.querySelector<HTMLElement>('[data-testid="kn-sprint-21-edit"]');
    expect(item).toBeTruthy();
    item?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(edited).toEqual([waiting]);
    expect(document.body.querySelector('[data-testid="kn-sprint-21-edit"]')).toBeNull();
  });

  it('labels the progress bar and flags an overdue sprint with a badge', async () => {
    await render(
      sprint({ state: 'IN_PROGRESS', endDate: '2020-01-01', capacity: 8, plannedEffort: 8 }),
      none,
    );
    expect(query('kn-sprint-21-progress')?.getAttribute('aria-label')).toBeTruthy();
    expect(query('kn-sprint-21-progress')?.getAttribute('aria-valuetext')).toBeTruthy();
    expect(query('kn-sprint-21-days-left')?.getAttribute('tuiBadge')).not.toBeNull();
  });

  it('counts down to the planned start of a sprint activated early', async () => {
    await render(
      sprint({ state: 'IN_PROGRESS', startDate: '2099-01-01', endDate: '2099-01-14' }),
      none,
    );
    expect(query('kn-sprint-21-days-left')?.textContent).toContain('planning.sprints.startsIn');
    expect(query('kn-sprint-21-days-left')?.getAttribute('tuiBadge')).toBeNull();
  });

  it('offers the burndown in the menu of a started sprint only', async () => {
    const started = sprint({ state: 'IN_PROGRESS' });
    await render(started, none, false);
    const opened: Sprint[] = [];
    fixture.componentInstance.burndown.subscribe((s) => opened.push(s));
    query('kn-sprint-21-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(document.body.querySelector('[data-testid="kn-sprint-21-edit"]')).toBeNull();
    document.body
      .querySelector<HTMLElement>('[data-testid="kn-report-sprint-21-burndown"]')
      ?.click();
    await fixture.whenStable();
    expect(opened).toEqual([started]);
  });

  const openMenu = async () => {
    query('kn-sprint-21-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
  };
  const item = (testid: string) =>
    document.body.querySelector<HTMLElement>(`[data-testid="${testid}"]`);

  it('has no burndown item for a waiting sprint', async () => {
    await render(sprint(), none, false);
    await openMenu();
    expect(item('kn-report-sprint-21-burndown')).toBeNull();
  });

  it('lists the legacy entries of a waiting sprint in order and emits them', async () => {
    const waiting = sprint();
    await render(waiting, {
      ...none,
      edit: true,
      delete: true,
      activate: true,
      autoPlan: true,
      unplanAll: true,
    });
    const emitted: string[] = [];
    const column = fixture.componentInstance;
    column.planStories.subscribe(() => emitted.push('plan'));
    column.activate.subscribe(() => emitted.push('activate'));
    column.autoPlan.subscribe(() => emitted.push('autoPlan'));
    column.unplanAll.subscribe(() => emitted.push('unplanAll'));
    column.details.subscribe(() => emitted.push('details'));
    await openMenu();
    const order = Array.from(
      document.body.querySelectorAll('tui-data-list [tuiOption], tui-data-list button'),
    ).map((entry) => entry.getAttribute('data-testid'));
    expect(order).toEqual([
      'kn-sprint-21-plan-stories',
      'kn-sprint-21-menu-activate',
      'kn-sprint-21-task-board',
      'kn-sprint-21-menu-autoplan',
      'kn-sprint-21-menu-unplan-all',
      'kn-sprint-21-menu-print',
      'kn-sprint-21-menu-notes',
      'kn-sprint-21-menu-details',
      'kn-sprint-21-edit',
      'kn-sprint-21-delete',
    ]);
    expect(item('kn-sprint-21-task-board')?.getAttribute('href')).toBe(
      '/projects/KAN/board?sprint=S1',
    );
    for (const id of ['plan-stories', 'menu-autoplan', 'menu-unplan-all']) {
      item(`kn-sprint-21-${id}`)!.click();
      await fixture.whenStable();
      await openMenu();
    }
    item('kn-sprint-21-menu-activate')!.click();
    expect(emitted).toEqual(['plan', 'autoPlan', 'unplanAll', 'activate']);
  });

  it('offers Stop and Plan stories for a running sprint', async () => {
    await render(sprint({ state: 'IN_PROGRESS' }), { ...none, close: true });
    await openMenu();
    expect(item('kn-sprint-21-menu-close')).toBeTruthy();
    expect(item('kn-sprint-21-plan-stories')).toBeTruthy();
  });

  it('offers Reactivate but no Plan stories for a done sprint', async () => {
    await render(sprint({ state: 'DONE' }), { ...none, reopen: true });
    await openMenu();
    expect(item('kn-sprint-21-menu-reopen')).toBeTruthy();
    expect(item('kn-sprint-21-plan-stories')).toBeNull();
  });

  it('keeps the menu for a read-only member: task board, notes and details only', async () => {
    await render(sprint(), none, false);
    await openMenu();
    expect(item('kn-sprint-21-task-board')).toBeTruthy();
    expect(item('kn-sprint-21-menu-details')).toBeTruthy();
    expect(item('kn-sprint-21-menu-print')?.getAttribute('href')).toBe(
      '/projects/KAN/planning/sprints/S1/print',
    );
    expect(item('kn-sprint-21-plan-stories')).toBeNull();
    const notes: number[] = [];
    fixture.componentInstance.generateNotes.subscribe((s) => notes.push(s.id));
    item('kn-sprint-21-menu-notes')!.click();
    expect(notes).toEqual([21]);
  });
  it('shows Plan as the primary shortcut of an empty future sprint, like legacy', async () => {
    const future = sprint({ startDate: '2099-01-01', endDate: '2099-01-14' });
    await render(future, { ...none, activate: true, autoPlan: true });
    const button = query('kn-sprint-21-plan');
    expect(button?.getAttribute('data-appearance')).toBe('primary');
    expect(query('kn-sprint-21-activate')).toBeNull();
    const planned: Sprint[] = [];
    fixture.componentInstance.planStories.subscribe((s) => planned.push(s));
    button?.click();
    expect(planned).toEqual([future]);
  });

  it('links the task board as the shortcut of a sprint the user cannot change', async () => {
    await render(sprint({ state: 'DONE' }), none, false);
    const link = query('kn-sprint-21-task-board-button');
    expect(link?.tagName).toBe('A');
    expect(link?.getAttribute('href')).toBe('/projects/KAN/board?sprint=S1');
  });
});
