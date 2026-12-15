// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_BREAKPOINT, provideTaiga } from '@taiga-ui/core';
import { release } from '../../../core/backlog/testing';
import { ReleaseActions } from '../../../core/planning/planning-rules';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { Release } from '../../../model/planning';
import { ReleaseList } from './release-list';

const none: ReleaseActions = {
  edit: false,
  delete: false,
  activate: false,
  close: false,
  reopen: false,
  createSprint: false,
  generateSprints: false,
  autoPlan: false,
  unplanAll: false,
};

describe('ReleaseList', () => {
  let fixture: ComponentFixture<ReleaseList>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(
    releases: Release[],
    actions: Map<number, ReleaseActions>,
    selectedId: number | null = null,
    phone = false,
  ) {
    await TestBed.configureTestingModule({
      imports: [
        ReleaseList,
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
    fixture = TestBed.createComponent(ReleaseList);
    fixture.componentRef.setInput('releases', releases);
    fixture.componentRef.setInput('actions', actions);
    fixture.componentRef.setInput('selectedId', selectedId);
    mountPortals();
    await fixture.whenStable();
  }

  it('shows the empty state without its own create action', async () => {
    await render([], new Map());
    expect(query('kn-release-list-empty')).toBeTruthy();
    expect(query('kn-release-list-empty-create-button')).toBeNull();
  });

  it('shows a state badge and only the allowed transitions per release', async () => {
    const wait = release({ id: 1, orderNumber: 1 });
    const running = release({ id: 2, orderNumber: 2, state: 'IN_PROGRESS' });
    const done = release({ id: 3, orderNumber: 3, state: 'DONE' });
    await render(
      [done, wait, running],
      new Map([
        [1, { ...none, activate: true, delete: true, edit: true }],
        [2, { ...none, close: true, edit: true }],
        [3, { ...none, reopen: true, edit: true }],
      ]),
    );
    expect(query('kn-release-1-activate')).toBeTruthy();
    expect(query('kn-release-1-close')).toBeNull();
    expect(query('kn-release-2-close')).toBeTruthy();
    expect(query('kn-release-2-close')?.getAttribute('data-appearance')).toBe('secondary');
    expect(query('kn-release-2-activate')).toBeNull();
    expect(query('kn-release-3-reopen')).toBeTruthy();
    expect(query('kn-release-1-menu')).toBeTruthy();
    expect(query('kn-release-2-state')?.textContent).toContain('planning.state.IN_PROGRESS');
    const names = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid$="-name"]'),
    ).map((node) => node.getAttribute('data-testid'));
    expect(names).toEqual(['kn-release-1-name', 'kn-release-2-name', 'kn-release-3-name']);
  });

  it('shows no action for a release without permissions', async () => {
    await render([release()], new Map([[1, none]]));
    expect(query('kn-release-1-activate')).toBeNull();
    // Details stay reachable for a reader.
    expect(query('kn-release-1-menu')).toBeTruthy();
  });

  it('lists the legacy release entries and offers sprint creation on the selected release only', async () => {
    const planning = { createSprint: true, generateSprints: true, autoPlan: true, unplanAll: true };
    await render(
      [release({ id: 1 }), release({ id: 2, orderNumber: 2, name: 'R2' })],
      new Map([
        [1, { ...none, ...planning, edit: true, activate: true }],
        [2, { ...none, ...planning }],
      ]),
      1,
    );
    const emitted: string[] = [];
    fixture.componentInstance.createSprint.subscribe(() => emitted.push('sprint'));
    fixture.componentInstance.autoPlan.subscribe(() => emitted.push('autoPlan'));
    fixture.componentInstance.unplanAll.subscribe(() => emitted.push('unplanAll'));
    fixture.componentInstance.details.subscribe(() => emitted.push('details'));
    query('kn-release-2-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(document.body.querySelector('[data-testid="kn-release-2-new-sprint"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="kn-release-2-menu-autoplan"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="kn-release-2-details"]')).toBeTruthy();
    document.body.querySelector<HTMLElement>('[data-testid="kn-release-2-details"]')!.click();
    await fixture.whenStable();
    await settlePortals();
    query('kn-release-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const order = Array.from(document.body.querySelectorAll('tui-data-list button')).map((node) =>
      node.getAttribute('data-testid'),
    );
    expect(order).toEqual([
      'kn-release-1-menu-activate',
      'kn-release-1-new-sprint',
      'kn-release-1-generate-sprints',
      'kn-release-1-menu-autoplan',
      'kn-release-1-menu-unplan-all',
      'kn-release-1-notes',
      'kn-release-1-details',
      'kn-release-1-edit',
    ]);
    const groups = Array.from(
      document.body.querySelectorAll('tui-data-list > button, tui-data-list > hr'),
    ).map((node) => (node.tagName === 'HR' ? '|' : node.getAttribute('data-testid')));
    expect(groups.join(' ')).toBe(
      'kn-release-1-menu-activate | kn-release-1-new-sprint kn-release-1-generate-sprints | ' +
        'kn-release-1-menu-autoplan kn-release-1-menu-unplan-all | ' +
        'kn-release-1-notes kn-release-1-details kn-release-1-edit |',
    );
    document.body.querySelector<HTMLElement>('[data-testid="kn-release-1-new-sprint"]')!.click();
    await fixture.whenStable();
    await settlePortals();
    for (const item of ['menu-autoplan', 'menu-unplan-all']) {
      query('kn-release-1-menu')?.click();
      await fixture.whenStable();
      await settlePortals();
      document.body.querySelector<HTMLElement>(`[data-testid="kn-release-1-${item}"]`)!.click();
      await fixture.whenStable();
      await settlePortals();
    }
    expect(emitted).toEqual(['details', 'sprint', 'autoPlan', 'unplanAll']);
    const notes: number[] = [];
    fixture.componentInstance.generateNotes.subscribe((r) => notes.push(r.id));
    query('kn-release-2-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    document.body.querySelector<HTMLElement>('[data-testid="kn-release-2-notes"]')!.click();
    expect(notes).toEqual([2]);
  });

  it('emits the selected release and the transition requests', async () => {
    const wait = release();
    await render([wait], new Map([[1, { ...none, activate: true }]]));
    const selected: Release[] = [];
    const activated: Release[] = [];
    fixture.componentInstance.select.subscribe((r) => selected.push(r));
    fixture.componentInstance.activate.subscribe((r) => activated.push(r));
    query('kn-release-1-select')?.click();
    query('kn-release-1-activate')?.click();
    expect(selected).toEqual([wait]);
    expect(activated).toEqual([wait]);
  });

  it('opens the row menu, runs an item and closes it', async () => {
    const wait = release();
    await render([wait], new Map([[1, { ...none, edit: true, delete: true }]]));
    document.body.appendChild(fixture.nativeElement);
    const edited: Release[] = [];
    fixture.componentInstance.edit.subscribe((r) => edited.push(r));
    const document_ = document.body;
    expect(document_.querySelector('[data-testid="kn-release-1-edit"]')).toBeNull();
    query('kn-release-1-menu')?.click();
    await fixture.whenStable();
    await settlePortals();
    const item = document_.querySelector<HTMLElement>('[data-testid="kn-release-1-edit"]');
    expect(item).toBeTruthy();
    expect(query('kn-release-1-menu')?.getAttribute('aria-expanded')).toBe('true');
    item?.click();
    await fixture.whenStable();
    await settlePortals();
    expect(edited).toEqual([wait]);
    expect(document_.querySelector('[data-testid="kn-release-1-edit"]')).toBeNull();
    // Focus is on the menu button, so a dialog opened by the item gives it back there.
    expect(document.activeElement).toBe(query('kn-release-1-menu'));
  });

  it('opens the row menu in a dialog on a phone and closes it when an item runs', async () => {
    const wait = release();
    await render([wait], new Map([[1, { ...none, edit: true }]]), null, true);
    document.body.appendChild(fixture.nativeElement);
    const edited: Release[] = [];
    fixture.componentInstance.edit.subscribe((r) => edited.push(r));
    const button = query('kn-release-1-menu');
    expect(button?.getAttribute('aria-haspopup')).toBe('dialog');
    button?.click();
    await fixture.whenStable();
    await settlePortals();
    const item = document.querySelector<HTMLElement>(
      'tui-dialog [data-testid="kn-release-1-edit"]',
    );
    expect(item).toBeTruthy();
    item?.click();
    await fixture.whenStable();
    await settlePortals();
    // The item runs once the dialog has given the focus back to the menu button.
    await vi.waitFor(() => expect(edited).toEqual([wait]));
    expect(document.activeElement).toBe(button);
    expect(document.querySelector('tui-dialog')).toBeNull();
  });

  it('opens the row menu from the keyboard with the arrow key', async () => {
    await render([release()], new Map([[1, { ...none, edit: true }]]));
    query('kn-release-1-menu')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    await fixture.whenStable();
    await settlePortals();
    expect(document.body.querySelector('[data-testid="kn-release-1-edit"]')).toBeTruthy();
  });
});
