// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Observable, of, throwError } from 'rxjs';
import { SettingsAccess } from '../../../core/settings/settings-access';
import { ProjectSummary } from '../../../model/project';
import { ManagedProjects } from './managed-projects';

const project = (id: number, name: string): ProjectSummary => ({
  id,
  pkey: `P${id}`,
  name,
  privateProject: false,
  archived: false,
  myRoles: ['SCRUM_MASTER'],
  team: { id: 1, name: 'Team' },
});

describe('ManagedProjects', () => {
  let fixture: ComponentFixture<ManagedProjects>;
  let answer: () => Observable<ProjectSummary[]>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ManagedProjects, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideRouter([]),
        provideTaiga(),
        { provide: SettingsAccess, useValue: { managedProjects: () => answer() } },
      ],
    });
  });

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(ManagedProjects);
    await fixture.whenStable();
  }

  it('lists the managed projects by name, each leading to its own settings', async () => {
    answer = () => of([project(4, 'Zeta'), project(2, 'alpha')]);
    await render();
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        '[data-testid^="kn-managed-projects-row-"]',
      ),
    );
    expect(rows.map((row) => row.dataset['testid'])).toEqual([
      'kn-managed-projects-row-2',
      'kn-managed-projects-row-4',
    ]);
    expect(el('kn-managed-projects-settings-link-4')?.getAttribute('href')).toBe(
      '/projects/P4/settings',
    );
    expect(el('kn-managed-projects-title-count')?.textContent).toContain('2');
    expect(el('kn-page-crumb-settings-projects')?.getAttribute('href')).toBe('/settings/projects');
  });

  it('shows the error state with a retry when the projects cannot be read', async () => {
    answer = () => throwError(() => ({ status: 403, error: { code: 'FORBIDDEN' } }));
    await render();
    expect(el('kn-managed-projects-error')).toBeTruthy();
    answer = () => of([]);
    el('kn-managed-projects-retry-button')!.click();
    await fixture.whenStable();
    expect(el('kn-managed-projects-error')).toBeNull();
    expect(el('kn-managed-projects-empty')).toBeTruthy();
  });
});
