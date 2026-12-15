// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import {
  AdminTestBed,
  assistantSettings,
  byTestId,
  configureAdminTest,
  configuredAssistant,
} from '../../../core/admin/testing';
import { AssistantSettings, AssistantSettingsRequest } from '../../../model/assistant';
import { ProjectSummary } from '../../../model/project';
import { AdminAssistant } from './admin-assistant';

const URL = '/api/v1/admin/assistant-settings';
const project = (id: number, name: string, pkey: string): ProjectSummary =>
  ({
    id,
    name,
    pkey,
    privateProject: false,
    archived: false,
    myRoles: [],
  }) as unknown as ProjectSummary;

describe('AdminAssistant', () => {
  let fixture: ComponentFixture<AdminAssistant>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const text = (testId: string) => el(testId)?.textContent?.trim() ?? '';
  const form = () => (fixture.componentInstance as unknown as { form: FormGroup }).form;
  const type = async (testId: string, value: string) => {
    const input = el(testId) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const patch = async (value: Record<string, unknown>) => {
    form().patchValue(value);
    await fixture.whenStable();
  };
  const submit = async () => {
    el('kn-admin-assistant-save-button')!.click();
    await fixture.whenStable();
  };

  const flushLoad = async (
    settings: AssistantSettings,
    mine: ProjectSummary[] = [],
    open: ProjectSummary[] = [],
  ) => {
    bed.http.expectOne(URL).flush(settings);
    bed.http
      .expectOne((r) => r.url === '/api/v1/projects' && r.params.get('scope') === 'mine')
      .flush(mine);
    bed.http
      .expectOne((r) => r.url === '/api/v1/projects' && r.params.get('scope') === 'public')
      .flush(open);
    await fixture.whenStable();
  };

  const show = async (
    settings: AssistantSettings,
    mine: ProjectSummary[] = [],
    open: ProjectSummary[] = [],
  ) => {
    fixture = TestBed.createComponent(AdminAssistant);
    await fixture.whenStable();
    await flushLoad(settings, mine, open);
  };

  beforeEach(async () => {
    bed = await configureAdminTest(AdminAssistant, [provideRouter([])]);
  });

  afterEach(() => bed.http.verify());

  it('shows the skeleton while loading, then the error with a retry', async () => {
    fixture = TestBed.createComponent(AdminAssistant);
    await fixture.whenStable();
    expect(el('kn-admin-assistant-loading')).toBeTruthy();

    bed.http.expectOne(URL).flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    // The failed settings call cancels the project lists.
    bed.http.match((r) => r.url === '/api/v1/projects');
    await fixture.whenStable();
    expect(text('kn-admin-assistant-error')).toContain('errors.FORBIDDEN');

    el('kn-admin-assistant-retry-button')!.click();
    await flushLoad(assistantSettings());
    expect(el('kn-admin-assistant-error')).toBeNull();
    expect(el('kn-admin-assistant-form')).toBeTruthy();
  });

  it('not configured: says so, asks for a key, cannot test, asks for consent', async () => {
    await show(assistantSettings());
    expect(text('kn-admin-assistant-status')).toBe('admin.assistant.status.notConfigured');
    expect(el('kn-admin-assistant-status')?.dataset['appearance']).toBe('info');
    expect(el('kn-admin-assistant-key-input')).toBeTruthy();
    expect(el('kn-admin-assistant-key-saved')).toBeNull();
    expect((el('kn-assistant-test-button') as HTMLButtonElement).disabled).toBe(true);
    expect(el('kn-admin-assistant-consent-checkbox')).toBeNull();
    expect(el('kn-admin-assistant-consent-no-url')).toBeTruthy();
    expect(text('kn-admin-assistant-data-warning')).toContain(
      'admin.assistant.activation.warningNoUrl',
    );

    await patch({ provider: 'ANTHROPIC' });
    expect((el('kn-admin-assistant-base-url-input') as HTMLInputElement).value).toBe(
      'https://api.anthropic.com',
    );
    expect(el('kn-admin-assistant-consent-checkbox')).toBeTruthy();
    await patch({ provider: 'OLLAMA' });
    expect(form().controls['baseUrl'].value).toBe('http://localhost:11434');
  });

  it('checks the required fields before sending anything', async () => {
    await show(assistantSettings());
    await submit();
    expect(el('kn-admin-assistant-provider-error')?.textContent).toContain('validation.required');
    expect(el('kn-admin-assistant-base-url-error')?.textContent).toContain('validation.required');
    expect(el('kn-admin-assistant-model-error')?.textContent).toContain('validation.required');

    await patch({ provider: 'ANTHROPIC', baseUrl: 'ftp://host', model: 'm' });
    await submit();
    expect(el('kn-admin-assistant-base-url-error')?.textContent).toContain(
      'admin.assistant.errors.baseUrl',
    );
    expect(el('kn-admin-assistant-key-error')?.textContent).toContain(
      'admin.assistant.errors.keyRequired',
    );
    bed.http.expectNone(URL);
  });

  it('turning on needs the consent, which names the origin and is sent once', async () => {
    await show(assistantSettings());
    await patch({ provider: 'OLLAMA', model: 'llama3', enabled: true });
    await type('kn-admin-assistant-base-url-input', 'http://ollama.lan:11434/');
    await submit();
    expect(el('kn-admin-assistant-consent-error')?.textContent).toContain(
      'admin.assistant.errors.consent',
    );
    bed.http.expectNone(URL);

    await patch({ consent: true });
    await submit();
    const req = bed.http.expectOne(URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      provider: 'OLLAMA',
      baseUrl: 'http://ollama.lan:11434/',
      model: 'llama3',
      apiKey: null,
      enabled: true,
      consent: true,
      allowedProjectIds: [],
      usageCap: null,
      usageUnit: 'REQUESTS',
      usagePeriod: 'MONTH',
    } satisfies AssistantSettingsRequest);
    req.flush(
      configuredAssistant({
        provider: 'OLLAMA',
        baseUrl: 'http://ollama.lan:11434',
        model: 'llama3',
        apiKeyStored: false,
        consent: {
          origin: 'http://ollama.lan:11434',
          givenAt: '2026-12-01T10:00:00Z',
          givenBy: 'admin',
        },
      }),
    );
    await fixture.whenStable();
    expect(bed.notify).toHaveBeenCalledWith('admin.assistant.saved', { appearance: 'positive' });
    expect(text('kn-admin-assistant-status')).toBe('admin.assistant.status.enabled');
    expect(el('kn-admin-assistant-consent-given')).toBeTruthy();
    expect(el('kn-admin-assistant-consent-checkbox')).toBeNull();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('never shows a saved key: "Key saved · replace", and a new key is sent only when typed', async () => {
    await show(configuredAssistant());
    expect(el('kn-admin-assistant-key-saved')).toBeTruthy();
    expect(el('kn-admin-assistant-key-input')).toBeNull();
    expect(text('kn-admin-assistant-status')).toBe('admin.assistant.status.enabled');

    el('kn-admin-assistant-key-replace-button')!.click();
    await fixture.whenStable();
    expect((el('kn-admin-assistant-key-input') as HTMLInputElement).value).toBe('');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);

    el('kn-admin-assistant-key-keep-button')!.click();
    await fixture.whenStable();
    expect(el('kn-admin-assistant-key-input')).toBeNull();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    el('kn-admin-assistant-key-replace-button')!.click();
    await fixture.whenStable();
    await type('kn-admin-assistant-key-input', 'sk-new-secret');
    await submit();
    const req = bed.http.expectOne(URL);
    expect(req.request.body.apiKey).toBe('sk-new-secret');
    expect(req.request.body.consent).toBe(false);
    req.flush(configuredAssistant());
    await fixture.whenStable();
    expect(el('kn-admin-assistant-key-input')).toBeNull();
    expect(el('kn-admin-assistant-key-saved')).toBeTruthy();
    expect((fixture.nativeElement as HTMLElement).innerHTML).not.toContain('sk-new-secret');
  });

  it('another host warns that the key is deleted and asks for consent again', async () => {
    await show(configuredAssistant());
    await type('kn-admin-assistant-base-url-input', 'https://proxy.example.com');
    expect(el('kn-admin-assistant-key-will-delete')).toBeTruthy();
    expect(el('kn-admin-assistant-key-input')).toBeTruthy();
    expect(el('kn-admin-assistant-consent-given')).toBeNull();
    expect(el('kn-admin-assistant-consent-checkbox')).toBeTruthy();
    expect(text('kn-admin-assistant-data-warning')).toContain('admin.assistant.activation.warning');
    expect((el('kn-assistant-test-button') as HTMLButtonElement).disabled).toBe(true);

    await type('kn-admin-assistant-key-input', 'sk-for-the-proxy');
    await type('kn-admin-assistant-base-url-input', configuredAssistant().baseUrl!);
    expect(el('kn-admin-assistant-key-input')).toBeNull();
    expect(form().value.apiKey).toBe('');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('shows the server refusal under the form', async () => {
    await show(configuredAssistant({ enabled: false }));
    await patch({ model: 'other' });
    await submit();
    bed.http
      .expectOne(URL)
      .flush({ code: 'ASSISTANT_CONSENT_REQUIRED' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-admin-assistant-server-error')).toBeTruthy();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('names the allowed projects, keeping the id of one the admin cannot see', async () => {
    await show(
      configuredAssistant({ allowedProjectIds: [2, 99] }),
      [project(2, 'Kanop', 'KAN')],
      [project(5, 'Docs', 'DOC')],
    );
    const component = fixture.componentInstance as unknown as {
      projects: () => { id: number }[];
      unknownProject: () => (id: number) => string;
    };
    expect(component.projects().map((item) => item.id)).toEqual([5, 2]);
    expect(component.unknownProject()(99)).toBe('admin.assistant.projects.unknown');
    expect(text('kn-admin-assistant-projects-hint')).toBe('admin.assistant.projects.someHint');
  });

  it('deletes the key after a confirmation', async () => {
    await show(configuredAssistant());
    bed.confirm.mockReturnValueOnce(of(true));
    el('kn-admin-assistant-key-delete-button')!.click();
    await fixture.whenStable();
    expect(bed.confirm).toHaveBeenCalled();
    const req = bed.http.expectOne(`${URL}/api-key`);
    expect(req.request.method).toBe('DELETE');
    req.flush(configuredAssistant({ apiKeyStored: false, enabled: false }));
    await fixture.whenStable();
    expect(el('kn-admin-assistant-key-saved')).toBeNull();
    expect(el('kn-admin-assistant-key-input')).toBeTruthy();
    expect(text('kn-admin-assistant-status')).toBe('admin.assistant.status.disabled');
  });

  it('shows the usage against the cap', async () => {
    await show(
      configuredAssistant({
        usageCap: 200,
        usage: { used: 50, periodStart: '2026-12-01T00:00:00Z', resetsAt: '2027-01-01T00:00:00Z' },
      }),
    );
    expect((el('kn-assistant-usage-bar') as HTMLProgressElement).value).toBe(50);
    expect(el('kn-admin-assistant-count-restarts')).toBeNull();

    await patch({ usagePeriod: configuredAssistant().usagePeriod === 'DAY' ? 'WEEK' : 'DAY' });
    expect(el('kn-assistant-usage-meter')).toBeNull();
    expect(text('kn-admin-assistant-count-restarts')).toBe('admin.assistant.usage.restartsOnSave');
  });
});
