// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDataList, provideTaiga } from '@taiga-ui/core';
import { SprintGroup } from '../../core/planning/sprint-groups';
import { Sprint } from '../../model/planning';
import { SprintGroupList } from './sprint-group-list';

const sprint = (id: number, index: number): Sprint =>
  ({ id, index, state: 'WAIT', startDate: '2026-01-01', endDate: '2026-01-14' }) as Sprint;

@Component({
  imports: [SprintGroupList, TuiDataList],
  template: `<tui-data-list>
    <kn-sprint-group-list
      testIdPrefix="kn-test-sprint-"
      [groups]="groups"
      [sprints]="sprints"
      [label]="label"
      [current]="current()"
      (picked)="picked.set($event.id)"
    />
  </tui-data-list>`,
})
class Host {
  readonly groups: SprintGroup[] = [
    { label: 'A release with a deliberately long name', ids: [8, 9] },
    { label: '', ids: [10] },
  ];
  readonly sprints = [sprint(8, 1), sprint(9, 2), sprint(10, 1)];
  readonly label = (value: Sprint) => `Sprint ${value.index}`;
  readonly picked = signal<number | null>(null);
  readonly current = signal<number | null>(null);
}

describe('SprintGroupList', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  it('lists the sprints by release, with the release name as an element', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const groups = root.querySelectorAll('tui-opt-group');
    expect(groups.length).toBe(2);
    expect(groups[0].getAttribute('aria-label')).toBe('A release with a deliberately long name');
    expect(groups[0].querySelector('.group-label')?.textContent?.trim()).toBe(
      'A release with a deliberately long name',
    );
    expect(groups[1].hasAttribute('aria-label')).toBe(false);
    expect(groups[1].querySelector('.group-label')).toBeNull();
    const option = root.querySelector<HTMLButtonElement>('[data-testid="kn-test-sprint-9"]')!;
    expect(option.textContent).toContain('Sprint 2');
    option.click();
    expect(fixture.componentInstance.picked()).toBe(9);
  });

  it('marks the current sprint of a menu', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.current.set(9);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const current = root.querySelector('[data-testid="kn-test-sprint-9"]')!;
    expect(current.getAttribute('aria-current')).toBe('true');
    const other = root.querySelector('[data-testid="kn-test-sprint-8"]')!;
    expect(other.hasAttribute('aria-current')).toBe(false);
  });
});
