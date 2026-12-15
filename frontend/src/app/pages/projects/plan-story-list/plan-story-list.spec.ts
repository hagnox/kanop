// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { sprint, story } from '../../../core/backlog/testing';
import { Story } from '../../../model/backlog';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Sprint } from '../../../model/planning';
import { PlanStoryList, StoryDrop } from './plan-story-list';

describe('PlanStoryList', () => {
  let fixture: ComponentFixture<PlanStoryList>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(stories: Story[], current: Sprint | null, canPlan = true) {
    await TestBed.configureTestingModule({
      imports: [
        PlanStoryList,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(PlanStoryList);
    fixture.componentRef.setInput('stories', stories);
    fixture.componentRef.setInput('pkey', 'KAN');
    fixture.componentRef.setInput('sprint', current);
    fixture.componentRef.setInput('targets', [sprint({ id: 21 }), sprint({ id: 22, index: 2 })]);
    fixture.componentRef.setInput('canPlan', canPlan);
    fixture.componentRef.setInput('testId', 'list');
    fixture.componentRef.setInput('labelKey', 'label');
    fixture.componentRef.setInput('emptyKey', 'empty');
    mountPortals();
    await fixture.whenStable();
  }

  const item = (testid: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(`[data-testid="${testid}"]`);

  async function openMenu(uid: number) {
    query(`kn-plan-story-${uid}-menu`)?.click();
    await fixture.whenStable();
    await settlePortals();
  }

  const predicate = () =>
    (
      fixture.componentInstance as unknown as {
        enterPredicate: (drag: unknown, drop: unknown) => boolean;
      }
    ).enterPredicate;

  const drag = (s: Story, from: unknown) => ({ data: s, dropContainer: { data: from } });

  it('shows the empty state', async () => {
    await render([], null);
    expect(query('list-empty')).toBeTruthy();
  });

  it('makes estimated backlog stories draggable with a planning menu', async () => {
    await render([story({ id: 31, uid: 3, state: 'ESTIMATED' })], null);
    expect(query('kn-plan-story-3-handle')).toBeTruthy();
    expect(query('kn-plan-story-3-menu')).toBeTruthy();
  });

  it('shows the full story key once', async () => {
    await render([story({ id: 31, uid: 3, state: 'ESTIMATED' })], null);
    expect(query('kn-plan-story-3-key')?.textContent?.trim()).toBe('KAN-3');
    expect(query('kn-plan-story-3-open')?.textContent).not.toContain('#3');
  });

  it('does not allow dragging an accepted story or anything without the role', async () => {
    await render([story({ id: 31, uid: 3, state: 'ACCEPTED' })], null);
    expect(query('kn-plan-story-3-handle')).toBeNull();
    expect(query('kn-plan-story-3-menu')).toBeNull();
    TestBed.resetTestingModule();
    await render([story({ id: 32, uid: 4, state: 'ESTIMATED' })], null, false);
    expect(query('kn-plan-story-4-handle')).toBeNull();
  });

  it('enables drops only where the rules allow them', async () => {
    const target = sprint({ id: 21 });
    await render([], target);
    const estimated = story({ state: 'ESTIMATED' });
    const planned = story({ state: 'PLANNED' });
    const drop = { data: { kind: 'sprint', sprint: target } };
    expect(predicate()(drag(estimated, { kind: 'backlog' }), drop)).toBe(true);
    expect(predicate()(drag(story({ state: 'ACCEPTED' }), { kind: 'backlog' }), drop)).toBe(false);
    expect(predicate()(drag(planned, drop.data), { data: { kind: 'backlog' } })).toBe(true);
  });

  it('draws stand-ins of the stories while deferred, then the draggable notes', async () => {
    const planned = [story({ id: 1, uid: 1, state: 'PLANNED' }), story({ id: 2, uid: 2 })];
    await render(planned, sprint({ id: 21 }));
    fixture.componentRef.setInput('deferred', true);
    await fixture.whenStable();
    const standins = (fixture.nativeElement as HTMLElement).querySelectorAll('li.standin');
    expect(standins).toHaveLength(2);
    expect(Array.from(standins).every((li) => li.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
    expect(fixture.debugElement.queryAll(By.directive(CdkDrag))).toHaveLength(0);
    expect(query('kn-plan-story-1')).toBeNull();

    fixture.componentRef.setInput('deferred', false);
    await fixture.whenStable();

    expect(fixture.debugElement.queryAll(By.directive(CdkDrag))).toHaveLength(2);
    expect(query('kn-plan-story-1-handle')).toBeTruthy();
    expect(query('list')?.querySelector('li.standin')).toBeNull();
  });

  it('refuses drops into a done sprint', async () => {
    const closed = sprint({ id: 21, state: 'DONE' });
    await render([], closed);
    const drop = { data: { kind: 'sprint', sprint: closed } };
    expect(predicate()(drag(story({ state: 'ESTIMATED' }), { kind: 'backlog' }), drop)).toBe(false);
  });

  it('offers done and undone in the row menu by story state in an in-progress sprint', async () => {
    const running = sprint({ state: 'IN_PROGRESS' });
    await render(
      [story({ id: 40, uid: 4, state: 'IN_PROGRESS' }), story({ id: 41, uid: 5, state: 'DONE' })],
      running,
    );
    expect(query('kn-plan-story-4-done')).toBeNull();
    expect(query('kn-plan-story-5-handle')).toBeNull();
    await openMenu(4);
    expect(item('kn-plan-story-4-done')?.textContent).toContain('backlog.detail.markDone');
    expect(item('kn-plan-story-4-undone')).toBeNull();
    await openMenu(5);
    expect(item('kn-plan-story-5-undone')?.textContent).toContain('backlog.detail.markInProgress');
    expect(item('kn-plan-story-5-done')).toBeNull();
  });

  it('shows each story as a sticky note with its key, name, effort and state', async () => {
    await render(
      [story({ id: 40, uid: 4, state: 'IN_PROGRESS', effort: 3 })],
      sprint({ id: 21, state: 'IN_PROGRESS' }),
    );
    expect(query('kn-plan-story-4-key')?.textContent?.trim()).toBe('KAN-4');
    expect(query('kn-plan-story-4-name')).toBeTruthy();
    expect(query('kn-plan-story-4-effort')).toBeTruthy();
    expect(query('kn-plan-story-4-state')?.textContent?.trim()).toBe('backlog.state.IN_PROGRESS');
  });

  it('emits done and open events', async () => {
    const running = sprint({ state: 'IN_PROGRESS' });
    const target = story({ id: 40, uid: 4, state: 'IN_PROGRESS' });
    await render([target], running);
    const done: Story[] = [];
    const opened: Story[] = [];
    fixture.componentInstance.done.subscribe((s) => done.push(s));
    fixture.componentInstance.open.subscribe((s) => opened.push(s));
    await openMenu(4);
    item('kn-plan-story-4-done')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(item('kn-plan-story-4-done')).toBeNull();
    query('kn-plan-story-4-open')?.click();
    expect(done).toEqual([target]);
    expect(opened).toEqual([target]);
  });

  it('emits a same-sprint drop for the keyboard move', async () => {
    const current = sprint({ id: 21 });
    const first = story({ id: 40, uid: 4, state: 'PLANNED' });
    await render([first, story({ id: 41, uid: 5, state: 'PLANNED' })], current);
    const drops: StoryDrop[] = [];
    fixture.componentInstance.dropped.subscribe((d) => drops.push(d));
    (
      fixture.componentInstance as unknown as {
        move: (s: Story, index: number, direction: 1 | -1) => void;
      }
    ).move(first, 0, 1);
    expect(drops).toHaveLength(1);
    expect(drops[0].index).toBe(1);
    expect(drops[0].from).toEqual(drops[0].to);
  });

  it('opens the row menu, runs an item and closes it', async () => {
    await render([story({ id: 31, uid: 3, state: 'ESTIMATED' })], null);
    const planned: unknown[] = [];
    fixture.componentInstance.plan.subscribe((request) => planned.push(request));
    expect(document.body.querySelector('[data-testid="kn-plan-story-3-plan-21"]')).toBeNull();
    query('kn-plan-story-3-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const item = document.body.querySelector<HTMLElement>(
      '[data-testid="kn-plan-story-3-plan-21"]',
    );
    expect(item).toBeTruthy();
    expect(item?.textContent).toMatch(/\d{4}/);
    expect(item?.closest('tui-opt-group[data-label="backlog.detail.plan"]')).toBeTruthy();
    item?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(planned.length).toBe(1);
    expect(document.body.querySelector('[data-testid="kn-plan-story-3-plan-21"]')).toBeNull();
  });

  it('lists the story menu entries of a planned story in legacy order', async () => {
    const current = sprint({ id: 21 });
    await render([story({ id: 40, uid: 4, state: 'PLANNED' })], current);
    const shifted: Story[] = [];
    fixture.componentInstance.shift.subscribe((s) => shifted.push(s));
    await openMenu(4);
    const ids = [...document.body.querySelectorAll('tui-data-list [data-testid]')].map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(ids).toEqual([
      'kn-plan-story-4-shift',
      'kn-plan-story-4-plan-22',
      'kn-plan-story-4-unplan',
    ]);
    expect(item('kn-plan-story-4-shift')?.textContent).toContain('backlog.detail.shiftToNext');
    expect(item('kn-plan-story-4-unplan')?.textContent).toContain('backlog.detail.unplan');
    item('kn-plan-story-4-shift')?.click();
    expect(shifted.length).toBe(1);
  });
});
