// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { byTestId, configureAdminTest, reconciliationReport } from '../../../core/admin/testing';
import { MappingReport } from './mapping-report';

describe('MappingReport', () => {
  let fixture: ComponentFixture<MappingReport>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const all = (testId: string) =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testId}"]`),
    );

  beforeEach(async () => {
    await configureAdminTest(MappingReport);
    fixture = TestBed.createComponent(MappingReport);
  });

  it('lists entries with action badges and counts only the actions present', async () => {
    fixture.componentRef.setInput('report', reconciliationReport());
    await fixture.whenStable();
    expect(all('kn-mapping-report-row').length).toBe(2);
    const actions = all('kn-mapping-report-action');
    expect(actions.map((a) => a.getAttribute('data-action'))).toEqual(['ADD', 'REMOVE']);
    expect(actions[1].getAttribute('data-appearance')).toBe('negative');
    expect(el('kn-mapping-report-count-ADD')?.textContent).toContain('1');
    expect(el('kn-mapping-report-count-UPDATE')).toBeNull();
  });

  it('shows a passing guard verdict', async () => {
    fixture.componentRef.setInput('report', reconciliationReport());
    await fixture.whenStable();
    const guard = el('kn-mapping-report-guard')!;
    expect(guard.getAttribute('data-blocked')).toBe('false');
    expect(guard.textContent).toContain('admin.scripting.guardOk');
  });

  it('shows a blocked guard verdict', async () => {
    fixture.componentRef.setInput(
      'report',
      reconciliationReport({ guard: { managedRows: 10, removedRows: 6, blocked: true } }),
    );
    await fixture.whenStable();
    const guard = el('kn-mapping-report-guard')!;
    expect(guard.getAttribute('data-blocked')).toBe('true');
    expect(guard.textContent).toContain('admin.scripting.guardBlocked');
  });

  it('says when there is nothing to change', async () => {
    fixture.componentRef.setInput('report', reconciliationReport({ entries: [], guard: null }));
    await fixture.whenStable();
    expect(el('kn-mapping-report-empty')).toBeTruthy();
    expect(el('kn-mapping-report-guard')).toBeNull();
  });
});
