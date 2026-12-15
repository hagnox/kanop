// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, convertToParamMap } from '@angular/router';
import { Observable, firstValueFrom, isObservable, of } from 'rxjs';
import { Project } from '../../model/project';
import { columnsPageTitle } from './columns-page-title';
import { ProjectContext } from './project-context';

describe('columnsPageTitle', () => {
  const ensureLoaded = vi.fn<(ref: unknown) => Observable<Partial<Project> | null>>();

  beforeEach(() => {
    ensureLoaded.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: ProjectContext, useValue: { ensureLoaded } }],
    });
  });

  async function titleAt(id: string | null): Promise<string> {
    const levels = [
      { paramMap: convertToParamMap({}) },
      { paramMap: convertToParamMap(id ? { id } : {}) },
    ];
    const route = { pathFromRoot: levels } as unknown as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      columnsPageTitle(route, {} as RouterStateSnapshot),
    );
    return String(isObservable(result) ? await firstValueFrom(result) : await result);
  }

  it('names the page after the Kanban board of a Kanban project', async () => {
    ensureLoaded.mockReturnValue(of({ type: 'KANBAN' }));
    expect(await titleAt('KAN')).toBe('project.sidebar.entries.columns.KANBAN');
    expect(ensureLoaded).toHaveBeenCalledWith('KAN');
  });

  it('falls back to the Scrum board when the project does not load', async () => {
    ensureLoaded.mockReturnValue(of(null));
    expect(await titleAt('KAN')).toBe('project.sidebar.entries.columns.SCRUM');
  });

  it('falls back to the Scrum board without a project in the address', async () => {
    expect(await titleAt(null)).toBe('project.sidebar.entries.columns.SCRUM');
    expect(ensureLoaded).not.toHaveBeenCalled();
  });
});
