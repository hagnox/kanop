// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { byTestId, configureAdminTest, scriptFile } from '../../../core/admin/testing';
import { ScriptingFiles } from './scripting-files';

describe('ScriptingFiles', () => {
  let fixture: ComponentFixture<ScriptingFiles>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  beforeEach(async () => {
    await configureAdminTest(ScriptingFiles);
    fixture = TestBed.createComponent(ScriptingFiles);
  });

  it('lists files with kind, status and the error message before the summary', async () => {
    fixture.componentRef.setInput('files', [
      scriptFile(),
      scriptFile({ name: 'broken', status: 'ERROR', message: 'runAs is required' }),
    ]);
    await fixture.whenStable();
    const ok = el('kn-scripting-files-row-HOOK-notify')!;
    expect(ok.textContent).toContain('admin.scripting.kind.HOOK');
    expect(byTestId(ok, 'kn-scripting-files-summary')?.textContent).toContain(
      'story.stateChanged async',
    );
    const broken = el('kn-scripting-files-row-HOOK-broken')!;
    expect(byTestId(broken, 'kn-scripting-files-status')?.getAttribute('data-status')).toBe(
      'ERROR',
    );
    expect(byTestId(broken, 'kn-scripting-files-message')?.textContent).toContain(
      'runAs is required',
    );
  });

  it('shows the empty state', async () => {
    fixture.componentRef.setInput('files', []);
    await fixture.whenStable();
    expect(el('kn-scripting-files-empty')?.textContent).toContain('admin.scripting.noFiles');
  });
});
