// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { Observable, firstValueFrom, of } from 'rxjs';
import { HasUnsavedChanges, unsavedChangesGuard } from './unsaved-changes-guard';

describe('unsavedChangesGuard', () => {
  const run = (component: HasUnsavedChanges) =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(
        component,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
  });

  it('lets the user leave a clean page', () => {
    const open = vi.spyOn(TestBed.inject(TuiDialogService), 'open');
    expect(run({ hasUnsavedChanges: () => false })).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });

  it('asks before leaving unsaved changes and stays when the user keeps editing', async () => {
    const open = vi.spyOn(TestBed.inject(TuiDialogService), 'open');
    open.mockReturnValueOnce(of(false));
    expect(
      await firstValueFrom(run({ hasUnsavedChanges: () => true }) as Observable<boolean>),
    ).toBe(false);
    open.mockReturnValueOnce(of(true));
    expect(
      await firstValueFrom(run({ hasUnsavedChanges: () => true }) as Observable<boolean>),
    ).toBe(true);
    expect(open.mock.calls[0][1]).toMatchObject({ label: 'common.discardTitle' });
  });

  it('lets a page ask in its own way', async () => {
    const open = vi.spyOn(TestBed.inject(TuiDialogService), 'open');
    const page = { hasUnsavedChanges: () => true, confirmLeave: () => of(false) };
    expect(await firstValueFrom(run(page) as Observable<boolean>)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
});
