// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ScriptingAvailability } from '../../admin/scripting-availability';
import { Auth } from '../../auth/auth';
import { ProjectApi } from '../../project/project-api';
import { AccountSidebar } from './account-sidebar';

@Component({ template: '' })
class Blank {}

describe('AccountSidebar', () => {
  let fixture: ComponentFixture<AccountSidebar>;
  const host = () => fixture.nativeElement as HTMLElement;
  const el = (testId: string) => host().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const entries = () =>
    Array.from(host().querySelectorAll<HTMLElement>('a.entry')).map(
      (entry) => entry.dataset['testid'],
    );
  const me = { id: 1, username: 'ada', email: 'a@x.io', firstName: 'Ada', lastName: 'Lovelace' };

  async function render(
    admin: boolean,
    scripting = false,
    url = '/settings/display',
    managed = false,
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        AccountSidebar,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        provideTaiga(),
        { provide: ScriptingAvailability, useValue: { enabled: vi.fn(() => of(scripting)) } },
        {
          provide: ProjectApi,
          useValue: {
            list: vi.fn(() =>
              of([
                { id: 1, myRoles: ['TEAM_MEMBER'] },
                ...(managed ? [{ id: 2, myRoles: ['PRODUCT_OWNER'] }] : []),
              ]),
            ),
          },
        },
      ],
    }).compileComponents();
    TestBed.inject(Auth).me.set({ ...me, admin });
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(AccountSidebar);
    await fixture.whenStable();
  }

  const groups = () =>
    Array.from(host().querySelectorAll<HTMLElement>('h2.section')).map(
      (title) => title.dataset['testid'],
    );

  it('shows the user, then the personal pages and the teams, nothing of the instance', async () => {
    await render(false);
    expect(el('kn-account-sidebar-name')?.textContent?.trim()).toBe('Ada Lovelace');
    expect(el('kn-account-sidebar-meta')?.textContent?.trim()).toBe('ada');
    expect(groups()).toEqual(['kn-account-sidebar-personal', 'kn-account-sidebar-teams']);
    expect(entries()).toEqual([
      'kn-settings-nav-display',
      'kn-settings-nav-notifications',
      'kn-settings-nav-security',
      'kn-settings-nav-tokens',
      'kn-settings-nav-forges',
      'kn-settings-nav-teams',
    ]);
    expect(el('kn-settings-nav-display')?.getAttribute('href')).toBe('/settings/display');
    expect(el('kn-settings-nav-teams')?.getAttribute('href')).toBe('/teams');
    expect(TestBed.inject(ScriptingAvailability).enabled).not.toHaveBeenCalled();
  });

  it('adds Projects I manage for a Product Owner or Scrum Master', async () => {
    await render(false, false, '/settings/projects', true);
    expect(groups()).toEqual([
      'kn-account-sidebar-personal',
      'kn-account-sidebar-teams',
      'kn-account-sidebar-projects',
    ]);
    expect(el('kn-settings-nav-projects')?.getAttribute('href')).toBe('/settings/projects');
    expect(el('kn-settings-nav-projects')?.getAttribute('aria-current')).toBe('page');
  });

  it('adds the instance pages for an administrator, scripts last where enabled', async () => {
    await render(true, true, '/settings/admin/users');
    expect(groups().at(-1)).toBe('kn-account-sidebar-instance');
    expect(entries().filter((id) => id?.startsWith('kn-admin-nav-'))).toEqual([
      'kn-admin-nav-access',
      'kn-admin-nav-users',
      'kn-admin-nav-branding',
      'kn-admin-nav-tags',
      'kn-admin-nav-audit',
      'kn-admin-nav-provisioning',
      'kn-admin-nav-assistant',
      'kn-admin-nav-scripting',
    ]);
    expect(el('kn-admin-nav-audit')?.getAttribute('href')).toBe('/settings/admin/audit');
    expect(el('kn-account-sidebar-meta')?.textContent).toContain('profile.info.administrator');
  });

  it('leaves scripts out where scripting is off', async () => {
    await render(true, false);
    expect(el('kn-admin-nav-provisioning')).toBeTruthy();
    expect(el('kn-admin-nav-scripting')).toBeNull();
  });

  it('marks the entry of the page shown, after each navigation', async () => {
    await render(true, false, '/teams/4');
    expect(el('kn-settings-nav-teams')?.getAttribute('aria-current')).toBe('page');
    await TestBed.inject(Router).navigateByUrl('/settings/admin/audit?x=1');
    await fixture.whenStable();
    expect(el('kn-settings-nav-teams')?.hasAttribute('aria-current')).toBe(false);
    expect(el('kn-admin-nav-audit')?.getAttribute('aria-current')).toBe('page');
  });
});
