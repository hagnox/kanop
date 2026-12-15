// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { UserSummary } from '../../model/project';
import { MemberFilter, distinctUsers, matchesMembers } from './member-filter';

const user = (id: number, firstName: string): UserSummary => ({
  id,
  username: `u${id}`,
  firstName,
  lastName: 'Doe',
});

@Component({
  imports: [MemberFilter],
  template: `<kn-member-filter
    testId="kn-members"
    label="Filter by member"
    [members]="members()"
    [current]="current()"
    [(selected)]="selected"
  />`,
})
class Host {
  readonly members = signal<UserSummary[]>([user(1, 'Ann'), user(2, 'Bob')]);
  readonly selected = signal<readonly number[]>([]);
  readonly current = signal<ReadonlySet<number> | null>(null);
}

describe('MemberFilter', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const query = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
    return { fixture, query };
  }

  it('toggles a member on and off, with aria-pressed and the name as label', async () => {
    const { fixture, query } = await render();
    const ann = query('kn-members-1')!;
    expect(ann.getAttribute('aria-label')).toBe('Ann Doe');
    expect(ann.getAttribute('aria-pressed')).toBe('false');
    ann.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toEqual([1]);
    expect(ann.getAttribute('aria-pressed')).toBe('true');
    query('kn-members-2')!.click();
    ann.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toEqual([2]);
  });

  it('drops picked members who leave the list and hides itself when the list is empty', async () => {
    const { fixture } = await render();
    const host = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'kn-member-filter',
    )!;
    fixture.componentInstance.selected.set([1, 2]);
    fixture.componentInstance.members.set([user(2, 'Bob')]);
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toEqual([2]);
    expect(host.hidden).toBe(false);
    fixture.componentInstance.members.set([]);
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toEqual([]);
    expect(host.hidden).toBe(true);
  });

  it('is a labelled group', async () => {
    const { fixture } = await render();
    const host = (fixture.nativeElement as HTMLElement).querySelector('kn-member-filter')!;
    expect(host.getAttribute('role')).toBe('group');
    expect(host.getAttribute('aria-label')).toBe('Filter by member');
  });

  it('puts the members past the fifth into the "+n" menu', async () => {
    const { fixture, query } = await render();
    fixture.componentInstance.members.set([1, 2, 3, 4, 5, 6, 7].map((id) => user(id, `M${id}`)));
    mountPortals();
    await fixture.whenStable();
    document.body.appendChild(fixture.nativeElement);
    expect(query('kn-members-5')).not.toBeNull();
    expect(query('kn-members-6')).toBeNull();
    const more = query('kn-members-more')!;
    expect(more.textContent?.trim()).toBe('+2');
    more.click();
    await settlePortals();
    document.querySelector<HTMLElement>('[data-testid="kn-members-7"]')!.click();
    await settlePortals();
    expect(fixture.componentInstance.selected()).toEqual([7]);
    expect(more.classList).toContain('pressed');
  });

  it('shows current members first and groups former ones in the menu, still selectable', async () => {
    const { fixture, query } = await render();
    fixture.componentInstance.members.set([1, 2, 3].map((id) => user(id, `M${id}`)));
    fixture.componentInstance.current.set(new Set([2]));
    mountPortals();
    await fixture.whenStable();
    document.body.appendChild(fixture.nativeElement);
    expect(query('kn-members-2')).not.toBeNull();
    expect(query('kn-members-1')).toBeNull();
    const more = query('kn-members-more')!;
    expect(more.textContent?.trim()).toBe('+2');
    expect(more.getAttribute('aria-label')).toBe('+2 · pageHeader.formerMembersCount');
    more.click();
    await settlePortals();
    const former = document.querySelector<HTMLElement>('[data-testid="kn-members-former"]')!;
    expect(former.getAttribute('aria-label')).toBe('pageHeader.formerMembers');
    former.querySelector<HTMLElement>('[data-testid="kn-members-3"]')!.click();
    await settlePortals();
    expect(fixture.componentInstance.selected()).toEqual([3]);
    await fixture.whenStable();
    expect(more.getAttribute('aria-label')).toBe(
      '+2 · pageHeader.formerMembersCount · pageHeader.pickedMembers',
    );
  });
});

describe('member filter helpers', () => {
  it('lists distinct users by name and skips unassigned', () => {
    const bob = user(2, 'Bob');
    expect(distinctUsers([bob, null, user(1, 'Ann'), bob]).map((u) => u.id)).toEqual([1, 2]);
  });

  it('keeps everything without selection, else only the picked users', () => {
    expect(matchesMembers(null, [])).toBe(true);
    expect(matchesMembers(null, [1])).toBe(false);
    expect(matchesMembers(user(1, 'Ann'), [1])).toBe(true);
    expect(matchesMembers(user(2, 'Bob'), [1])).toBe(false);
  });
});
