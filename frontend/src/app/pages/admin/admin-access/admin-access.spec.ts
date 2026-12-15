// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EMPTY } from 'rxjs';
import {
  AdminTestBed,
  byTestId,
  configureAdminTest,
  programmaticAccess,
} from '../../../core/admin/testing';
import { instanceKey } from '../../../core/instance-key';
import { ProgrammaticAccess } from '../../../model/programmatic-access';
import { AdminAccess } from './admin-access';

const URL = '/api/v1/admin/programmatic-access';
const NOTICE_KEY = 'kn-access-upgrade-notice-closed';

describe('AdminAccess', () => {
  let fixture: ComponentFixture<AdminAccess>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const text = (testId: string) => el(testId)?.textContent?.trim() ?? '';
  const toggle = (testId: string) => el(testId) as HTMLInputElement;

  const show = async (access: ProgrammaticAccess) => {
    fixture = TestBed.createComponent(AdminAccess);
    await fixture.whenStable();
    bed.http.expectOne(URL).flush(access);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    localStorage.removeItem(instanceKey(NOTICE_KEY));
    bed = await configureAdminTest(AdminAccess, [provideRouter([])]);
  });

  afterEach(() => bed.http.verify());

  it('shows the skeleton while loading, then the error with a retry', async () => {
    fixture = TestBed.createComponent(AdminAccess);
    await fixture.whenStable();
    expect(el('kn-admin-access-loading')).toBeTruthy();
    bed.http
      .expectOne(URL)
      .flush({ code: 'ACCESS_DENIED' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(text('kn-admin-access-error')).toContain('errors.ACCESS_DENIED');
    el('kn-admin-access-retry-button')!.click();
    bed.http.expectOne(URL).flush(programmaticAccess());
    await fixture.whenStable();
    expect(toggle('kn-admin-access-personalTokens-switch').checked).toBe(true);
  });

  it('turns personal tokens off after a confirmation naming the active tokens', async () => {
    await show(programmaticAccess());
    const input = toggle('kn-admin-access-personalTokens-switch');
    input.click();
    await fixture.whenStable();
    expect(bed.confirm).toHaveBeenCalled();
    const req = bed.http.expectOne(URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ personalTokensEnabled: false, mcpEnabled: true });
    req.flush(programmaticAccess({ personalTokensEnabled: false }));
    await fixture.whenStable();
    expect(input.checked).toBe(false);
    expect(text('kn-admin-access-personalTokens-state')).toBe(
      'admin.access.personalTokens.stateOff',
    );
    expect(bed.notify).toHaveBeenCalledWith('admin.access.personalTokens.offDone', {
      appearance: 'positive',
    });
  });

  it('keeps the switch on when the confirmation is cancelled', async () => {
    await show(programmaticAccess());
    bed.confirm.mockReturnValueOnce(EMPTY);
    const input = toggle('kn-admin-access-mcp-switch');
    input.click();
    await fixture.whenStable();
    expect(input.checked).toBe(true);
    bed.http.expectNone(URL);
  });

  it('turns a switch back on at once, without asking', async () => {
    await show(programmaticAccess({ mcpEnabled: false }));
    toggle('kn-admin-access-mcp-switch').click();
    await fixture.whenStable();
    expect(bed.confirm).not.toHaveBeenCalled();
    const req = bed.http.expectOne(URL);
    expect(req.request.body).toEqual({ personalTokensEnabled: true, mcpEnabled: true });
    req.flush(programmaticAccess());
    await fixture.whenStable();
    expect(toggle('kn-admin-access-mcp-switch').checked).toBe(true);
  });

  it('shows a switch forced off by the configuration as locked, naming the property', async () => {
    await show(
      programmaticAccess({
        mcpEnabled: false,
        mcpLockedBy: 'kanop.programmatic-access.force-mcp-off',
      }),
    );
    expect(toggle('kn-admin-access-mcp-switch').disabled).toBe(true);
    expect(el('kn-admin-access-mcp-locked')).toBeTruthy();
    expect(toggle('kn-admin-access-personalTokens-switch').disabled).toBe(false);
    expect(el('kn-admin-access-personalTokens-locked')).toBeNull();
  });

  it('tells an upgraded instance about the switches once', async () => {
    await show(programmaticAccess());
    expect(el('kn-admin-access-upgrade-notice')).toBeTruthy();
    el('kn-admin-access-upgrade-close')!.click();
    await fixture.whenStable();
    expect(el('kn-admin-access-upgrade-notice')).toBeNull();
    expect(localStorage.getItem(instanceKey(NOTICE_KEY))).toBe('true');
  });

  it('says nothing about an upgrade on a new instance, where both are off, even once one is on', async () => {
    await show(programmaticAccess({ personalTokensEnabled: false, mcpEnabled: false }));
    expect(el('kn-admin-access-upgrade-notice')).toBeNull();
    expect(el('kn-admin-access-why')).toBeTruthy();
    toggle('kn-admin-access-mcp-switch').click();
    await fixture.whenStable();
    bed.http.expectOne(URL).flush(programmaticAccess({ personalTokensEnabled: false }));
    await fixture.whenStable();
    expect(el('kn-admin-access-upgrade-notice')).toBeNull();
  });

  it('keeps the switch focusable while its change is saving', async () => {
    await show(programmaticAccess({ mcpEnabled: false }));
    const input = toggle('kn-admin-access-mcp-switch');
    input.click();
    await fixture.whenStable();
    expect(input.disabled).toBe(false);
    expect(input.getAttribute('aria-busy')).toBe('true');
    bed.http.expectOne(URL).flush(programmaticAccess());
    await fixture.whenStable();
  });

  it('counts MCP tokens as suspended while personal tokens are off', async () => {
    await show(programmaticAccess({ personalTokensEnabled: false }));
    expect(text('kn-admin-access-mcp-state')).toBe('admin.access.mcp.stateOnTokensOff');
  });
});
