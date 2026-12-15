// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  AdminTestBed,
  assistantSettings,
  byTestId,
  configureAdminTest,
  configuredAssistant,
} from '../../../core/admin/testing';
import { AssistantSettings } from '../../../model/assistant';
import { AssistantConnectionTest } from './assistant-connection-test';

const TEST = '/api/v1/admin/assistant-settings/test';

describe('AssistantConnectionTest', () => {
  let fixture: ComponentFixture<AssistantConnectionTest>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const button = () => el('kn-assistant-test-button') as HTMLButtonElement;

  const show = async (settings: AssistantSettings, unsaved = false) => {
    fixture = TestBed.createComponent(AssistantConnectionTest);
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('unsaved', unsaved);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    bed = await configureAdminTest(AssistantConnectionTest);
  });

  afterEach(() => bed.http.verify());

  it('says why it cannot test before a provider is saved or while the form has changes', async () => {
    await show(assistantSettings());
    expect(button().disabled).toBe(true);
    expect(el('kn-assistant-test-blocked')?.textContent).toContain(
      'admin.assistant.test.notConfigured',
    );

    await show(configuredAssistant(), true);
    expect(button().disabled).toBe(true);
    expect(el('kn-assistant-test-blocked')?.textContent).toContain(
      'admin.assistant.test.saveFirst',
    );
  });

  it('shows a success beside the button', async () => {
    await show(configuredAssistant());
    button().click();
    bed.http
      .expectOne(TEST)
      .flush({ ok: true, outcome: 'OK', providerStatus: 200, providerCode: null });
    await fixture.whenStable();
    const outcome = el('kn-assistant-test-outcome');
    expect(outcome?.dataset['ok']).toBe('true');
    expect(outcome?.textContent).toContain('admin.assistant.test.outcome.OK');
    expect(outcome?.textContent).not.toContain('HTTP');
  });

  it('shows the classified failure with the provider status and code', async () => {
    await show(configuredAssistant());
    button().click();
    bed.http.expectOne(TEST).flush({
      ok: false,
      outcome: 'AUTH_REFUSED',
      providerStatus: 401,
      providerCode: 'authentication_error',
    });
    await fixture.whenStable();
    const outcome = el('kn-assistant-test-outcome');
    expect(outcome?.dataset['ok']).toBe('false');
    expect(outcome?.textContent).toContain(
      'admin.assistant.test.outcome.AUTH_REFUSED (HTTP 401, authentication_error)',
    );
  });

  it('shows a refused test as the translated error, and a new save clears the result', async () => {
    await show(configuredAssistant());
    button().click();
    bed.http
      .expectOne(TEST)
      .flush({ code: 'ASSISTANT_KEY_UNREADABLE' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(el('kn-assistant-test-outcome')?.textContent).toContain('errors.UNKNOWN');

    fixture.componentRef.setInput('settings', configuredAssistant({ model: 'other' }));
    await fixture.whenStable();
    expect(el('kn-assistant-test-outcome')).toBeNull();
  });
});
