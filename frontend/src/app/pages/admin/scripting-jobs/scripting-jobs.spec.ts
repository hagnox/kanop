// SPDX-License-Identifier: AGPL-3.0-only
import { HttpRequest } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, byTestId, configureAdminTest, scriptJob } from '../../../core/admin/testing';
import { ScriptingJobs } from './scripting-jobs';

const isJobs = (r: HttpRequest<unknown>) => r.url === '/api/v1/admin/scripting/jobs';

describe('ScriptingJobs', () => {
  let fixture: ComponentFixture<ScriptingJobs>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  const start = async () => {
    fixture = TestBed.createComponent(ScriptingJobs);
    await fixture.whenStable();
    bed.http.expectOne(isJobs).flush({
      items: [
        scriptJob(),
        scriptJob({ id: 2, status: 'DEAD', attempts: 5, lastError: 'HTTP 500' }),
        scriptJob({ id: 3, status: 'FAILED', attempts: 1 }),
      ],
      total: 3,
    });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    bed = await configureAdminTest(ScriptingJobs);
  });

  afterEach(() => bed.http.verify());

  it('offers retry for failed and dead jobs only', async () => {
    await start();
    expect(el('kn-scripting-jobs-retry-button-1')).toBeNull();
    expect(el('kn-scripting-jobs-retry-button-2')).toBeTruthy();
    expect(el('kn-scripting-jobs-retry-button-3')).toBeTruthy();
    expect(el('kn-scripting-jobs-error-text')?.textContent).toContain('HTTP 500');
  });

  it('retries a job and replaces its row', async () => {
    await start();
    el('kn-scripting-jobs-retry-button-2')!.click();
    const req = bed.http.expectOne('/api/v1/admin/scripting/jobs/2/retry');
    expect(req.request.method).toBe('POST');
    req.flush(scriptJob({ id: 2, status: 'PENDING' }));
    await fixture.whenStable();
    expect(el('kn-scripting-jobs-retry-button-2')).toBeNull();
    expect(bed.notify).toHaveBeenCalledWith('admin.scripting.retried', {
      appearance: 'positive',
    });
  });

  it('reports INVALID_JOB_STATE and reloads the page', async () => {
    await start();
    el('kn-scripting-jobs-retry-button-3')!.click();
    bed.http
      .expectOne('/api/v1/admin/scripting/jobs/3/retry')
      .flush({ code: 'INVALID_JOB_STATE' }, { status: 409, statusText: 'Conflict' });
    expect(bed.notify).toHaveBeenCalledWith('errors.UNKNOWN', {
      appearance: 'negative',
    });
    bed.http.expectOne(isJobs).flush({ items: [], total: 0 });
    await fixture.whenStable();
    expect(el('kn-scripting-jobs-empty')?.textContent).toContain('admin.scripting.noJobs');
  });
});
