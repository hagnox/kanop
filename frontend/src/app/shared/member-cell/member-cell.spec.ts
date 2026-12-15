// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { byTestId } from '../../core/admin/testing';
import { MemberCell } from './member-cell';

describe('MemberCell', () => {
  let fixture: ComponentFixture<MemberCell>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const user = {
    id: 1,
    username: 'alice',
    firstName: 'Alice',
    lastName: 'Martin',
    photoUrl: null,
  };

  async function render(inputs: { owner?: boolean; source?: string | null } = {}) {
    await TestBed.configureTestingModule({
      imports: [
        MemberCell,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(MemberCell);
    fixture.componentRef.setInput('user', user);
    fixture.componentRef.setInput('testIdPrefix', 'kn-x');
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
  }

  it('shows the avatar and the user label in one block, without badges for a plain member', async () => {
    await render();
    const name = el('kn-x-name')!;
    expect(name.textContent?.trim()).toBe('Alice Martin (alice)');
    expect(name.parentElement?.querySelector('kn-user-avatar')).toBeTruthy();
    expect(el('kn-x-owner-badge')).toBeNull();
    expect(el('kn-x-managed-badge')).toBeNull();
  });

  it('marks the team owner with the shared owner badge', async () => {
    await render({ owner: true });
    expect(el('kn-x-owner-badge')?.textContent).toContain('teams.members.ownerBadge');
  });

  it('names the mapping managing the membership', async () => {
    await render({ source: 'ldap-devs' });
    expect(el('kn-x-managed-badge')?.textContent).toContain('project.members.managedBy');
  });
});
