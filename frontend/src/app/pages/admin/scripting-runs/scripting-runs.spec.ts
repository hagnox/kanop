// SPDX-License-Identifier: AGPL-3.0-only
import { HttpRequest } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, byTestId, configureAdminTest, scriptRun } from '../../../core/admin/testing';
import { ScriptingRuns } from './scripting-runs';

const isRuns = (r: HttpRequest<unknown>) => r.url === '/api/v1/admin/scripting/runs';

describe('ScriptingRuns', () => {
  let fixture: ComponentFixture<ScriptingRuns>;
  let bed: AdminTestBed;
  type Internals = { kind: { set(v: string | null): void }; status: { set(v: string): void } };
  const internals = () => fixture.componentInstance as unknown as Internals;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  beforeEach(async () => {
    bed = await configureAdminTest(ScriptingRuns);
    fixture = TestBed.createComponent(ScriptingRuns);
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('loads the first page and shows status, duration and the truncated error', async () => {
    const req = bed.http.expectOne(isRuns);
    expect(req.request.params.get('page')).toBe('0');
    req.flush({
      items: [
        scriptRun(),
        scriptRun({ id: 2, status: 'FAILED', durationMs: 2500, error: 'TypeError: x is null' }),
      ],
      total: 2,
    });
    await fixture.whenStable();
    expect(el('kn-scripting-runs-row-1')!.textContent).toContain('42 ms');
    const failed = el('kn-scripting-runs-row-2')!;
    expect(byTestId(failed, 'kn-scripting-runs-status')?.getAttribute('data-status')).toBe(
      'FAILED',
    );
    expect(byTestId(failed, 'kn-scripting-runs-duration')?.textContent).toBe('2.5 s');
    expect(byTestId(failed, 'kn-scripting-runs-error-text')?.textContent).toContain('TypeError');
    expect(el('kn-scripting-runs-pagination')).toBeNull();
  });

  it('reloads from the first page when a filter changes', async () => {
    bed.http.expectOne(isRuns).flush({ items: [scriptRun()], total: 45 });
    await fixture.whenStable();
    expect(el('kn-scripting-runs-pagination')).toBeTruthy();
    internals().kind.set('SCHEDULE');
    internals().status.set('TIMEOUT');
    await fixture.whenStable();
    const req = bed.http.expectOne(isRuns);
    expect(req.request.params.get('kind')).toBe('SCHEDULE');
    expect(req.request.params.get('status')).toBe('TIMEOUT');
    expect(req.request.params.get('page')).toBe('0');
    req.flush({ items: [], total: 0 });
    await fixture.whenStable();
    expect(el('kn-scripting-runs-empty')?.textContent).toContain('admin.scripting.noRuns');
  });

  it('shows the error state with the backend code', async () => {
    bed.http
      .expectOne(isRuns)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-scripting-runs-error')?.textContent).toContain('errors.FORBIDDEN');
    el('kn-scripting-runs-retry-button')!.click();
    bed.http.expectOne(isRuns).flush({ items: [], total: 0 });
  });
});
