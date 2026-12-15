// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ScriptingAvailability } from '../admin/scripting-availability';
import { Auth } from '../auth/auth';
import { ProjectApi } from '../project/project-api';
import { SettingsAccess } from './settings-access';

describe('SettingsAccess', () => {
  const user = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U' };
  let list: ReturnType<typeof vi.fn>;
  let enabled: ReturnType<typeof vi.fn>;

  function setup(admin: boolean, projects: unknown = of([]), scripting = true): SettingsAccess {
    list = vi.fn(() => projects);
    enabled = vi.fn(() => of(scripting));
    TestBed.configureTestingModule({
      providers: [
        { provide: ProjectApi, useValue: { list } },
        { provide: ScriptingAvailability, useValue: { enabled } },
        {
          provide: Auth,
          useValue: { me: signal({ ...user, admin }), ensureLoaded: () => of({ ...user, admin }) },
        },
      ],
    });
    return TestBed.inject(SettingsAccess);
  }

  it('keeps the projects the user is Product Owner or Scrum Master of', async () => {
    const access = setup(
      false,
      of([
        { id: 1, myRoles: ['TEAM_MEMBER'] },
        { id: 2, myRoles: ['PRODUCT_OWNER'] },
        { id: 3, myRoles: ['STAKEHOLDER', 'SCRUM_MASTER'] },
      ]),
    );
    const projects = await firstValueFrom(access.managedProjects());
    expect(projects.map((project) => project.id)).toEqual([2, 3]);
    expect(list).toHaveBeenCalledWith('mine');
  });

  it('answers each right, asking the scripting status of an administrator only', async () => {
    let access = setup(false);
    expect(await firstValueFrom(access.allowed('user'))).toBe(true);
    expect(await firstValueFrom(access.allowed('admin'))).toBe(false);
    expect(await firstValueFrom(access.allowed('scripting'))).toBe(false);
    expect(await firstValueFrom(access.allowed('projectManager'))).toBe(false);
    expect(enabled).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    access = setup(
      true,
      throwError(() => new Error('down')),
    );
    expect(await firstValueFrom(access.allowed('admin'))).toBe(true);
    expect(await firstValueFrom(access.allowed('scripting'))).toBe(true);
    expect(await firstValueFrom(access.allowed('projectManager'))).toBe(false);
  });

  it('lists the personal sections at once, then every section the user may see', async () => {
    const access = setup(true, of([{ id: 2, myRoles: ['SCRUM_MASTER'] }]), false);
    const seen: string[][] = [];
    access.visibleSections().subscribe((sections) => seen.push(sections.map((s) => s.id)));
    TestBed.tick();
    expect(seen[0]).toEqual(['display', 'notifications', 'security', 'tokens', 'forges', 'teams']);
    expect(seen.at(-1)).toEqual([
      ...seen[0],
      'projects',
      'access',
      'users',
      'branding',
      'tags',
      'audit',
      'provisioning',
      'assistant',
    ]);
  });
});
