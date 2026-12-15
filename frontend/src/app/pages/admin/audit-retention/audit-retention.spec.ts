// SPDX-License-Identifier: AGPL-3.0-only
import { HttpRequest } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { AuditRetention } from './audit-retention';

const isSettings = (r: HttpRequest<unknown>) => r.url === '/api/v1/admin/audit-settings';

describe('AuditRetention', () => {
  let fixture: ComponentFixture<AuditRetention>;
  let bed: AdminTestBed;
  const internals = () =>
    fixture.componentInstance as unknown as { days: { set(v: number | null): void } };
  const saveButton = () =>
    byTestId(
      fixture.nativeElement as HTMLElement,
      'kn-audit-retention-save-button',
    ) as HTMLButtonElement;

  beforeEach(async () => {
    bed = await configureAdminTest(AuditRetention);
    fixture = TestBed.createComponent(AuditRetention);
    await fixture.whenStable();
    bed.http.expectOne(isSettings).flush({ retentionDays: 365 });
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('saves a changed retention within the bounds and confirms it', async () => {
    expect(saveButton().disabled).toBe(true);
    internals().days.set(29);
    await fixture.whenStable();
    expect(saveButton().disabled).toBe(true);
    internals().days.set(90);
    await fixture.whenStable();
    expect(saveButton().disabled).toBe(false);
    saveButton().click();
    const req = bed.http.expectOne(isSettings);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ retentionDays: 90 });
    req.flush({ retentionDays: 90 });
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('admin.audit.retention.saved', {
      appearance: 'positive',
    });
    expect(saveButton().disabled).toBe(true);
  });

  it('reports a refused change', async () => {
    internals().days.set(3650);
    await fixture.whenStable();
    saveButton().click();
    bed.http
      .expectOne(isSettings)
      .flush({ code: 'VALIDATION_ERROR' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('errors.UNKNOWN', { appearance: 'negative' });
    expect(saveButton().disabled).toBe(false);
  });
});
