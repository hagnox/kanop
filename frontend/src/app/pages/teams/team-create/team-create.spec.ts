// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { AdminTestBed, configureAdminTest } from '../../../core/admin/testing';
import { team } from '../../../core/team/testing';
import { TeamDirectory } from '../team-directory';
import { TeamForm } from '../team-form/team-form';
import { TeamCreate } from './team-create';

describe('TeamCreate', () => {
  let fixture: ComponentFixture<TeamCreate>;
  let bed: AdminTestBed;

  beforeEach(async () => {
    bed = await configureAdminTest(TeamCreate, [provideRouter([]), TeamDirectory]);
    fixture = TestBed.createComponent(TeamCreate);
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('adds the created team to the list and opens it', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const form = fixture.debugElement.query(By.directive(TeamForm)).componentInstance as TeamForm;
    form.saved.emit(team({ id: 9, name: 'New' }));
    expect(
      TestBed.inject(TeamDirectory)
        .teams()
        .map((item) => item.id),
    ).toEqual([9]);
    expect(navigate).toHaveBeenCalledWith([9], { relativeTo: TestBed.inject(ActivatedRoute) });
  });

  it('reports the unsaved changes of its form', () => {
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });
});
