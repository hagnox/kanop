// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdminTestBed, configureAdminTest } from '../../../../core/admin/testing';
import { mountPortals, settlePortals } from '../../../../core/testing-root';
import { StoryFilters } from '../../../../model/backlog';
import { SavedFilter } from '../../../../model/saved-filter';
import { SavedFilters } from './saved-filters';

const URL = '/api/v1/projects/5/saved-filters';
const NONE: StoryFilters = { search: '', featureId: null, type: null, tag: null, creatorIds: [] };

function saved(overrides: Partial<SavedFilter>): SavedFilter {
  return {
    id: 1,
    name: 'Filter',
    shared: false,
    ownerId: 1,
    mine: true,
    editable: true,
    search: null,
    featureId: null,
    storyType: null,
    tag: null,
    creatorIds: [],
    actorId: null,
    ...overrides,
  };
}

@Component({
  imports: [SavedFilters],
  template: `<kn-saved-filters
    [projectId]="5"
    [filters]="filters()"
    [filtering]="filtering()"
    [canSave]="canSave()"
    [canShare]="false"
    (apply)="applied.push($event); filters.set($event)"
  />`,
})
class Host {
  readonly filters = signal<StoryFilters>(NONE);
  readonly filtering = computed(() => this.filters() !== NONE);
  readonly canSave = signal(true);
  readonly applied: StoryFilters[] = [];
}

describe('SavedFilters', () => {
  let fixture: ComponentFixture<Host>;
  let bed: AdminTestBed;
  const list = [
    saved({
      id: 1,
      name: 'Team defects',
      shared: true,
      mine: false,
      editable: false,
      storyType: 'DEFECT',
    }),
    saved({ id: 2, name: 'Mine', search: 'login' }),
  ];
  const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

  beforeEach(async () => {
    bed = await configureAdminTest(Host);
    fixture = TestBed.createComponent(Host);
    // The list request keeps the fixture unstable until it is answered.
    TestBed.tick();
    bed.http.expectOne(URL).flush(list);
    await fixture.whenStable();
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    bed.http.verify();
  });

  async function openMenu(): Promise<void> {
    mountPortals();
    // Mounted after the portals (which reset the document's test roots): the trigger is looked up there too.
    document.body.appendChild(fixture.nativeElement);
    byId('kn-saved-filters-button')!.click();
    await fixture.whenStable();
    await settlePortals();
  }

  it('lists the shared filters apart from the own ones and applies one', async () => {
    await openMenu();

    expect(byId('kn-saved-filters-group-shared')!.textContent).toContain('Team defects');
    expect(byId('kn-saved-filters-group-own')!.textContent).toContain('Mine');
    byId('kn-saved-filter-2')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.applied).toEqual([
      { search: 'login', featureId: null, type: null, tag: null, creatorIds: [], actorId: null },
    ]);
    expect(byId('kn-saved-filters-button')!.textContent).toContain('Mine');
    expect(byId('kn-saved-filters-rename')).not.toBeNull();
  });

  it('marks the applied filter in the menu', async () => {
    await openMenu();
    byId('kn-saved-filter-2')!.click();
    await fixture.whenStable();
    byId('kn-saved-filters-button')!.click();
    await fixture.whenStable();
    await settlePortals();
    expect(byId('kn-saved-filter-2')!.getAttribute('aria-checked')).toBe('true');
    expect(byId('kn-saved-filter-2')!.querySelector('tui-icon')).not.toBeNull();
    expect(byId('kn-saved-filter-1')!.querySelector('tui-icon')).toBeNull();
  });

  it('offers no rename or delete on a shared filter the caller may not change', async () => {
    await openMenu();
    byId('kn-saved-filter-1')!.click();
    await fixture.whenStable();
    expect(byId('kn-saved-filters-button')!.textContent).toContain('Team defects');
    expect(byId('kn-saved-filters-rename')).toBeNull();
    expect(byId('kn-saved-filters-delete')).toBeNull();
  });

  it('forgets the applied filter once the bar criteria change', async () => {
    await openMenu();
    byId('kn-saved-filter-2')!.click();
    await fixture.whenStable();
    fixture.componentInstance.filters.set({ ...NONE, search: 'other' });
    await fixture.whenStable();
    expect(byId('kn-saved-filters-button')!.textContent).toContain('backlog.savedFilters.label');
  });

  it('saves the current criteria only when there are some', async () => {
    await openMenu();
    expect((byId('kn-saved-filters-save') as HTMLButtonElement).disabled).toBe(true);
    fixture.componentInstance.filters.set({ ...NONE, type: 'TECHNICAL' });
    await fixture.whenStable();
    expect((byId('kn-saved-filters-save') as HTMLButtonElement).disabled).toBe(false);
    bed.confirm.mockReturnValueOnce(of(saved({ id: 9, name: 'Tech', storyType: 'TECHNICAL' })));
    byId('kn-saved-filters-save')!.click();
    TestBed.tick();
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      data: {
        projectId: 5,
        canShare: false,
        criteria: {
          search: null,
          featureId: null,
          storyType: 'TECHNICAL',
          tag: null,
          creatorIds: [],
        },
      },
    });
    bed.http
      .expectOne(URL)
      .flush([...list, saved({ id: 9, name: 'Tech', storyType: 'TECHNICAL' })]);
    await fixture.whenStable();
    expect(byId('kn-saved-filters-button')!.textContent).toContain('Tech');
  });

  it('deletes the applied filter after a confirmation', async () => {
    await openMenu();
    byId('kn-saved-filter-2')!.click();
    await fixture.whenStable();
    byId('kn-saved-filters-delete')!.click();
    TestBed.tick();
    const req = bed.http.expectOne(`${URL}/2`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    TestBed.tick();
    bed.http.expectOne(URL).flush([list[0]]);
    await fixture.whenStable();
    expect(byId('kn-saved-filters-delete')).toBeNull();
    expect(document.activeElement).toBe(byId('kn-saved-filters-button'));
    expect(bed.notify).toHaveBeenCalled();
  });

  it('announces a list that could not be loaded', async () => {
    await openMenu();
    byId('kn-saved-filter-2')!.click();
    await fixture.whenStable();
    byId('kn-saved-filters-delete')!.click();
    TestBed.tick();
    bed.http.expectOne(`${URL}/2`).flush(null);
    TestBed.tick();
    bed.http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    byId('kn-saved-filters-button')!.click();
    await fixture.whenStable();
    await settlePortals();
    expect(byId('kn-saved-filters-error')!.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('has no save entry for a reader who may not save', async () => {
    fixture.componentInstance.canSave.set(false);
    await fixture.whenStable();
    await openMenu();
    expect(byId('kn-saved-filters-save')).toBeNull();
  });
});
