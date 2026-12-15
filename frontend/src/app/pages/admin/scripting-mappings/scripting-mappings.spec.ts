// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  AdminTestBed,
  byTestId,
  configureAdminTest,
  reconciliationReport,
  scriptRun,
  scriptingStatus,
} from '../../../core/admin/testing';
import { ScriptingMappings } from './scripting-mappings';

describe('ScriptingMappings', () => {
  let fixture: ComponentFixture<ScriptingMappings>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  beforeEach(async () => {
    bed = await configureAdminTest(ScriptingMappings);
    fixture = TestBed.createComponent(ScriptingMappings);
    fixture.componentRef.setInput('files', scriptingStatus().files);
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('lists mapping files and schedules separately', () => {
    expect(el('kn-scripting-mappings-row-ldap')).toBeTruthy();
    expect(el('kn-scripting-mappings-row-notify')).toBeNull();
    expect(el('kn-scripting-schedules-row-nightly')).toBeTruthy();
  });

  it('shows the dry-run report without applying', async () => {
    el('kn-scripting-mappings-dry-run-button-ldap')!.click();
    const req = bed.http.expectOne('/api/v1/admin/scripting/mappings/ldap/dry-run');
    expect(req.request.method).toBe('POST');
    req.flush(reconciliationReport());
    await fixture.whenStable();
    const report = el('kn-scripting-mappings-report')!;
    expect(report.getAttribute('data-applied')).toBe('false');
    expect(byTestId(report, 'kn-mapping-report-table')).toBeTruthy();
    expect(bed.confirm).not.toHaveBeenCalled();
  });

  it('applies a mapping after a named confirmation', async () => {
    el('kn-scripting-mappings-apply-button-ldap')!.click();
    expect(bed.confirm.mock.calls[0][1]).toMatchObject({
      label: 'admin.scripting.confirmApply.title',
    });
    bed.http.expectOne('/api/v1/admin/scripting/mappings/ldap/run').flush(reconciliationReport());
    await fixture.whenStable();
    expect(el('kn-scripting-mappings-report')?.getAttribute('data-applied')).toBe('true');
    expect(bed.notify).toHaveBeenCalledWith('admin.scripting.applied', {
      appearance: 'positive',
    });
  });

  it('warns when the removal guard blocked the run', async () => {
    el('kn-scripting-mappings-apply-button-ldap')!.click();
    bed.http
      .expectOne('/api/v1/admin/scripting/mappings/ldap/run')
      .flush(reconciliationReport({ guard: { managedRows: 10, removedRows: 6, blocked: true } }));
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('admin.scripting.guardBlocked', {
      appearance: 'negative',
    });
  });

  it('runs a schedule now and reports a backend conflict', async () => {
    el('kn-scripting-schedules-run-button-nightly')!.click();
    bed.http
      .expectOne('/api/v1/admin/scripting/schedules/nightly/run')
      .flush(scriptRun({ kind: 'SCHEDULE', name: 'nightly' }));
    expect(bed.notify).toHaveBeenLastCalledWith('admin.scripting.ranNow', {
      appearance: 'positive',
    });
    await fixture.whenStable();

    el('kn-scripting-schedules-run-button-nightly')!.click();
    bed.http
      .expectOne('/api/v1/admin/scripting/schedules/nightly/run')
      .flush({ code: 'ALREADY_RUNNING' }, { status: 409, statusText: 'Conflict' });
    expect(bed.notify).toHaveBeenLastCalledWith('errors.UNKNOWN', { appearance: 'negative' });
  });

  it('shows the empty state without mapping files', async () => {
    fixture.componentRef.setInput('files', []);
    await fixture.whenStable();
    expect(el('kn-scripting-mappings-empty')).toBeTruthy();
    expect(el('kn-scripting-schedules-table')).toBeNull();
  });
});
