// SPDX-License-Identifier: AGPL-3.0-only
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  AdminTestBed,
  byTestId,
  configureAdminTest,
  scriptingStatus,
} from '../../../core/admin/testing';
import { AdminScripting } from './admin-scripting';

const STATUS = '/api/v1/admin/scripting/status';

describe('AdminScripting', () => {
  let fixture: ComponentFixture<AdminScripting>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  const start = async () => {
    fixture = TestBed.createComponent(AdminScripting);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    bed = await configureAdminTest(AdminScripting, [provideRouter([])]);
  });

  afterEach(() => bed.http.verify());

  it('shows the skeleton while the status loads', async () => {
    await start();
    expect(el('kn-admin-scripting-loading')).toBeTruthy();
    bed.http.expectOne(STATUS).flush(scriptingStatus());
  });

  it('shows the disabled block and no reload button when scripting is off', async () => {
    await start();
    bed.http.expectOne(STATUS).flush(scriptingStatus({ enabled: false, engine: null, files: [] }));
    await fixture.whenStable();
    expect(el('kn-admin-scripting-disabled')?.textContent).toContain('admin.scripting.disabled');
    expect(el('kn-admin-scripting-reload-button')).toBeNull();
    expect(el('kn-admin-scripting-tab-files')).toBeNull();
  });

  it('shows the engine version, mode badge, load time and the files tab', async () => {
    await start();
    bed.http.expectOne(STATUS).flush(scriptingStatus());
    await fixture.whenStable();
    expect(el('kn-admin-scripting-engine-version')?.textContent).toBe('25.0.0');
    expect(el('kn-admin-scripting-engine-mode')?.textContent).toContain(
      'admin.scripting.optimized',
    );
    expect(el('kn-admin-scripting-loaded-at')?.textContent?.trim()).not.toBe('');
    expect(el('kn-scripting-files-table')).toBeTruthy();
  });

  it('flags an interpreted engine', async () => {
    await start();
    bed.http
      .expectOne(STATUS)
      .flush(scriptingStatus({ engine: { version: '25.0.0', optimized: false } }));
    await fixture.whenStable();
    expect(el('kn-admin-scripting-engine-mode')?.getAttribute('data-appearance')).toBe('warning');
  });

  it('shows the error block with the backend code and retries', async () => {
    await start();
    bed.http
      .expectOne(STATUS)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-admin-scripting-error')?.textContent).toContain('errors.FORBIDDEN');
    el('kn-admin-scripting-retry-button')!.click();
    bed.http.expectOne(STATUS).flush(scriptingStatus());
    await fixture.whenStable();
    expect(el('kn-admin-scripting-error')).toBeNull();
  });

  it('reloads the configuration and replaces the status', async () => {
    await start();
    bed.http.expectOne(STATUS).flush(scriptingStatus());
    await fixture.whenStable();
    el('kn-admin-scripting-reload-button')!.click();
    const req = bed.http.expectOne('/api/v1/admin/scripting/reload');
    expect(req.request.method).toBe('POST');
    req.flush(scriptingStatus({ files: [] }));
    await fixture.whenStable();
    expect(el('kn-scripting-files-empty')).toBeTruthy();
    expect(bed.notify).toHaveBeenCalledWith('admin.scripting.reloaded', {
      appearance: 'positive',
    });
  });

  it('switches to the runs tab, which loads its first page', async () => {
    await start();
    bed.http.expectOne(STATUS).flush(scriptingStatus());
    await fixture.whenStable();
    el('kn-admin-scripting-tab-runs')!.click();
    await fixture.whenStable();
    bed.http
      .expectOne((r) => r.url === '/api/v1/admin/scripting/runs')
      .flush({ items: [], total: 0 });
    await fixture.whenStable();
    expect(el('kn-scripting-runs-empty')).toBeTruthy();
  });
});
