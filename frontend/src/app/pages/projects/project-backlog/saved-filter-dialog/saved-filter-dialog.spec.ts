// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../../core/admin/testing';
import { SavedFilter } from '../../../../model/saved-filter';
import { SavedFilterDialog, SavedFilterDialogData } from './saved-filter-dialog';

const URL = '/api/v1/projects/5/saved-filters';
const criteria = { search: 'login', featureId: null, storyType: null, tag: null, creatorIds: [] };

describe('SavedFilterDialog', () => {
  let fixture: ComponentFixture<SavedFilterDialog>;
  let bed: AdminTestBed;
  const completeWith = vi.fn();
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function open(data: Partial<SavedFilterDialogData> = {}): Promise<void> {
    completeWith.mockClear();
    const guard = { confirm: () => of(true) };
    bed = await configureAdminTest(SavedFilterDialog, [
      {
        provide: POLYMORPHEUS_CONTEXT,
        useValue: {
          completeWith,
          $implicit: { complete: vi.fn() },
          data: { projectId: 5, canShare: false, criteria, ...data },
          closable: guard,
          dismissible: guard,
        },
      },
    ]);
    fixture = TestBed.createComponent(SavedFilterDialog);
    await fixture.whenStable();
  }

  const fill = async (value: string) => {
    const input = el('kn-saved-filter-name-input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  const submit = async () => {
    el('kn-saved-filter-submit-button')!.click();
    await fixture.whenStable();
  };

  afterEach(() => bed.http.verify());

  it('saves the criteria under a trimmed name, private when sharing is not offered', async () => {
    await open();
    expect(el('kn-saved-filter-shared-checkbox')).toBeNull();
    await fill('  Logins ');
    await submit();
    const req = bed.http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ...criteria, name: 'Logins', shared: false });
    req.flush({ id: 3 });
    expect(completeWith).toHaveBeenCalledWith({ id: 3 });
  });

  it('requires a name', async () => {
    await open();
    await submit();
    expect(el('kn-saved-filter-name-error')).not.toBeNull();
  });

  it('renames a filter and keeps its sharing, offered to a Product Owner', async () => {
    const filter = { id: 7, name: 'Old', shared: true } as SavedFilter;
    await open({ filter, canShare: true });
    expect((el('kn-saved-filter-shared-checkbox') as HTMLInputElement).checked).toBe(true);
    await fill('New');
    await submit();
    const req = bed.http.expectOne(`${URL}/7`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ...criteria, name: 'New', shared: true });
    req.flush({ id: 7 });
  });

  it('says when the name is taken and stays open', async () => {
    await open();
    await fill('Defects');
    await submit();
    bed.http
      .expectOne(URL)
      .flush({ code: 'SAVED_FILTER_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-saved-filter-name-error')).not.toBeNull();
    expect(el('kn-saved-filter-name-input')!.classList).toContain('ng-invalid');
    expect(completeWith).not.toHaveBeenCalled();
    expect(bed.notify).not.toHaveBeenCalled();
  });
});
