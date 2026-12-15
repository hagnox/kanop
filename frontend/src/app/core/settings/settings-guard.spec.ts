// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SettingsAccess } from './settings-access';
import { settingsGuard } from './settings-guard';

@Component({ template: '' })
class Blank {}

describe('settingsGuard', () => {
  async function open(url: string, granted: string[]): Promise<string> {
    const allowed = vi.fn((right: string) => of(granted.includes(right)));
    TestBed.configureTestingModule({
      providers: [
        { provide: SettingsAccess, useValue: { allowed } },
        provideRouter([
          { path: 'settings', component: Blank },
          {
            path: 'settings/admin/access',
            data: { settings: 'access' },
            canActivate: [settingsGuard],
            component: Blank,
          },
          {
            path: 'settings/admin/users',
            data: { settings: 'users' },
            canActivate: [settingsGuard],
            component: Blank,
          },
          {
            path: 'settings/admin/scripting',
            data: { settings: 'scripting' },
            canActivate: [settingsGuard],
            component: Blank,
          },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    return router.url;
  }

  it('opens a page with the right of its section', async () => {
    expect(await open('/settings/admin/users', ['admin'])).toBe('/settings/admin/users');
  });

  it('sends a user without that right to the settings hub', async () => {
    expect(await open('/settings/admin/users', ['projectManager'])).toBe('/settings');
  });

  it('sends an administrator without Scripts to the first page of the instance group', async () => {
    expect(await open('/settings/admin/scripting', ['admin'])).toBe('/settings/admin/access');
    TestBed.resetTestingModule();
    expect(await open('/settings/admin/scripting', [])).toBe('/settings');
  });
});
