// SPDX-License-Identifier: AGPL-3.0-only
import { HttpRequest } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TuiDay } from '@taiga-ui/cdk';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { AuditEvent } from '../../../model/audit';
import { AdminAudit } from './admin-audit';

const isEvents = (r: HttpRequest<unknown>) => r.url === '/api/v1/admin/audit-events';

function auditEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: 1,
    occurredAt: '2027-04-15T08:30:00Z',
    actorId: 3,
    actorName: 'alice',
    action: 'SIGN_IN',
    outcome: 'SUCCESS',
    targetType: null,
    targetId: null,
    targetLabel: null,
    detail: 'password',
    ipAddress: '203.0.113.7',
    ...overrides,
  };
}

describe('AdminAudit', () => {
  let fixture: ComponentFixture<AdminAudit>;
  let bed: AdminTestBed;
  type Internals = {
    action: { set(v: string | null): void };
    outcome: { set(v: string | null): void };
    from: { set(v: TuiDay | null): void };
    to: { set(v: TuiDay | null): void };
    exports(): { format: string; url: string }[];
  };
  const internals = () => fixture.componentInstance as unknown as Internals;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  beforeEach(async () => {
    bed = await configureAdminTest(AdminAudit, [provideRouter([])]);
    fixture = TestBed.createComponent(AdminAudit);
    await fixture.whenStable();
  });

  // The retention section asks for its own settings: answered here, tested in its own spec.
  afterEach(() => {
    bed.http
      .match((r) => r.url === '/api/v1/admin/audit-settings')
      .forEach((r) => r.flush({ retentionDays: 365 }));
    bed.http.verify();
  });

  it('lists the events with actor, action, outcome, target and address', async () => {
    const req = bed.http.expectOne(isEvents);
    expect(req.request.params.get('page')).toBe('0');
    req.flush({
      items: [
        auditEvent(),
        auditEvent({
          id: 2,
          actorId: null,
          actorName: null,
          outcome: 'FAILURE',
          detail: 'sso: INVALID',
        }),
        auditEvent({
          id: 3,
          action: 'PROJECT_MEMBER_SET',
          targetType: 'PROJECT',
          targetLabel: 'KAN',
          detail: 'carol: [TEAM_MEMBER]',
        }),
      ],
      total: 3,
    });
    await fixture.whenStable();
    const first = el('kn-admin-audit-row-1')!;
    expect(byTestId(first, 'kn-admin-audit-actor')?.textContent).toContain('alice');
    expect(byTestId(first, 'kn-admin-audit-action')?.textContent).toContain(
      'admin.audit.action.SIGN_IN',
    );
    expect(first.textContent).toContain('203.0.113.7');
    const failed = el('kn-admin-audit-row-2')!;
    expect(byTestId(failed, 'kn-admin-audit-actor')?.textContent).toContain(
      'admin.audit.unknownActor',
    );
    expect(byTestId(failed, 'kn-admin-audit-outcome')?.textContent).toContain(
      'admin.audit.outcome.FAILURE',
    );
    expect(el('kn-admin-audit-row-3')!.textContent).toContain('KAN');
    expect(el('kn-admin-audit-pagination')).toBeNull();
  });

  it('reloads from the first page with the filters that are set', async () => {
    bed.http.expectOne(isEvents).flush({ items: [auditEvent()], total: 45 });
    await fixture.whenStable();
    expect(el('kn-admin-audit-pagination')).toBeTruthy();
    internals().action.set('TOKEN_CREATED');
    internals().outcome.set('SUCCESS');
    internals().from.set(new TuiDay(2027, 3, 1));
    internals().to.set(new TuiDay(2027, 3, 30));
    await fixture.whenStable();
    const req = bed.http.expectOne(isEvents);
    expect(req.request.params.get('action')).toBe('TOKEN_CREATED');
    expect(req.request.params.get('outcome')).toBe('SUCCESS');
    expect(req.request.params.get('from')).toBe('2027-04-01');
    expect(req.request.params.get('to')).toBe('2027-04-30');
    expect(req.request.params.get('page')).toBe('0');
    req.flush({ items: [], total: 0 });
    await fixture.whenStable();
    expect(el('kn-admin-audit-empty')?.textContent).toContain('admin.audit.empty');
  });

  it('exports the filtered events as CSV or JSON', async () => {
    bed.http.expectOne(isEvents).flush({ items: [auditEvent()], total: 1 });
    await fixture.whenStable();
    expect(el('kn-admin-audit-export-button')).toBeTruthy();
    internals().outcome.set('FAILURE');
    await fixture.whenStable();
    bed.http.expectOne(isEvents).flush({ items: [], total: 0 });
    expect(internals().exports()).toEqual([
      { format: 'CSV', url: './api/v1/admin/audit-events/export?outcome=FAILURE&format=CSV' },
      { format: 'JSON', url: './api/v1/admin/audit-events/export?outcome=FAILURE&format=JSON' },
    ]);
  });

  it('shows other errors with a retry', async () => {
    bed.http
      .expectOne(isEvents)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-admin-audit-error')?.textContent).toContain('errors.FORBIDDEN');
    el('kn-admin-audit-retry-button')!.click();
    bed.http.expectOne(isEvents).flush({ items: [], total: 0 });
  });
});
