// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Member, MembersTable } from './members-table';

describe('MembersTable', () => {
  let fixture: ComponentFixture<MembersTable>;
  const user = (id: number, username: string) => ({
    id,
    username,
    firstName: username,
    lastName: 'Doe',
  });
  const members: Member[] = [
    { user: user(1, 'alice'), role: 'OWNER' },
    { user: user(2, 'bob'), role: 'READER' },
  ];
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function show(canManage: boolean): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        MembersTable,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(MembersTable);
    fixture.componentRef.setInput('members', members);
    fixture.componentRef.setInput('roles', ['READER', 'OWNER']);
    fixture.componentRef.setInput('roleLabel', (role: string) => `role ${role}`);
    fixture.componentRef.setInput('canManage', canManage);
    fixture.componentRef.setInput('protectedUserId', 1);
    fixture.componentRef.setInput('labels', 'x.members');
    fixture.componentRef.setInput('testIdPrefix', 'kn-x');
    await fixture.whenStable();
  }

  it('gives the protected member a hint instead of the controls', async () => {
    await show(true);
    expect(el('kn-x-protected-alice')).toBeTruthy();
    expect(el('kn-x-role-alice')?.textContent?.trim()).toBe('role OWNER');
    expect(el('kn-x-role-select-bob')).toBeTruthy();
  });

  it('makes the protected icon a Taiga tooltip, reachable by keyboard', async () => {
    await show(true);
    const icon = el('kn-x-protected-alice')!;
    expect(icon.hasAttribute('tuiTooltip')).toBe(true);
    expect(icon.getAttribute('tabindex')).toBe('0');
    expect(icon.getAttribute('aria-label')).toBe('x.members.protected');
  });

  it('heads the member column with the same key whatever the labels', async () => {
    await show(true);
    expect(el('kn-x-table')?.querySelector('th')?.textContent?.trim()).toBe('common.member');
  });

  it('stacks on phones with the role cell labelled', async () => {
    await show(true);
    expect(el('kn-x-table')?.classList).toContain('kn-stacked-table');
    expect(el('kn-x-role-select-bob')?.closest('td')?.getAttribute('data-label')).toBe(
      'x.members.role',
    );
  });

  it('asks to remove a member', async () => {
    await show(true);
    const removed: Member[] = [];
    fixture.componentInstance.remove.subscribe((member) => removed.push(member));
    el('kn-x-remove-button-bob')!.click();
    expect(removed.map((member) => member.user.username)).toEqual(['bob']);
  });

  it('only lists the roles to a reader', async () => {
    await show(false);
    expect(el('kn-x-role-bob')?.textContent?.trim()).toBe('role READER');
    expect(el('kn-x-role-select-bob')).toBeNull();
    expect(el('kn-x-remove-button-bob')).toBeNull();
  });

  it('builds the rows again with the saved roles on a new revision', async () => {
    await show(true);
    const row = el('kn-x-row-bob');
    fixture.componentRef.setInput('members', [...members]);
    await fixture.whenStable();
    expect(el('kn-x-row-bob')).toBe(row);

    fixture.componentRef.setInput('revision', 1);
    await fixture.whenStable();
    expect(el('kn-x-row-bob')).not.toBe(row);
  });
});
