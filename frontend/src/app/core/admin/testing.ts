// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, Provider, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Mock, vi } from 'vitest';
import {
  ReconciliationReport,
  ScriptFile,
  ScriptJob,
  ScriptRun,
  ScriptingStatus,
} from '../../model/scripting';
import { AssistantSettings } from '../../model/assistant';
import { BrandingItem, BrandingSettings, BrandingSetup } from '../../model/branding';
import { ProgrammaticAccess } from '../../model/programmatic-access';
import { AdminUser } from '../../model/user';

export const scriptFile = (patch: Partial<ScriptFile> = {}): ScriptFile => ({
  kind: 'HOOK',
  name: 'notify',
  file: 'hooks/notify.json',
  status: 'OK',
  message: null,
  summary: 'story.stateChanged async',
  ...patch,
});

export const scriptingStatus = (patch: Partial<ScriptingStatus> = {}): ScriptingStatus => ({
  enabled: true,
  dir: 'scripts',
  reloadMode: 'manual',
  engine: { version: '25.0.0', optimized: true },
  loadedAt: '2026-11-08T10:00:00Z',
  files: [
    scriptFile(),
    scriptFile({ kind: 'MAPPING', name: 'ldap', file: 'mappings/ldap.json', summary: 'login' }),
    scriptFile({ kind: 'SCHEDULE', name: 'nightly', file: 'schedules/nightly.json' }),
  ],
  ...patch,
});

export const scriptRun = (patch: Partial<ScriptRun> = {}): ScriptRun => ({
  id: 1,
  kind: 'HOOK',
  name: 'notify',
  trigger: 'story.stateChanged',
  status: 'OK',
  startedAt: '2026-11-08T10:00:00Z',
  durationMs: 42,
  runAs: 'system',
  caller: null,
  error: null,
  summary: null,
  ...patch,
});

export const scriptJob = (patch: Partial<ScriptJob> = {}): ScriptJob => ({
  id: 1,
  hook: 'notify',
  event: 'story.stateChanged',
  status: 'PENDING',
  attempts: 0,
  nextAttemptAt: null,
  lastError: null,
  createdAt: '2026-11-08T10:00:00Z',
  ...patch,
});

export const reconciliationReport = (
  patch: Partial<ReconciliationReport> = {},
): ReconciliationReport => ({
  entries: [
    {
      action: 'ADD',
      projectKey: 'KAN',
      user: { id: 3, username: 'bob', firstName: 'Bob', lastName: 'X' },
      roles: ['TEAM_MEMBER'],
      previousRoles: [],
      reason: null,
    },
    {
      action: 'REMOVE',
      projectKey: 'KAN',
      user: { id: 4, username: 'eve', firstName: 'Eve', lastName: 'Y' },
      roles: [],
      previousRoles: ['SCRUM_MASTER'],
      reason: null,
    },
  ],
  guard: { managedRows: 10, removedRows: 1, blocked: false },
  ...patch,
});

export const adminUser = (patch: Partial<AdminUser> = {}): AdminUser => ({
  id: 2,
  username: 'alice',
  email: 'alice@example.org',
  firstName: 'Alice',
  lastName: 'Doe',
  admin: false,
  enabled: true,
  registrationPending: false,
  passwordSet: true,
  lastLoginAt: '2026-11-08T10:00:00Z',
  lastAdministrator: false,
  ...patch,
});

export const brandingSettings = (patch: Partial<BrandingSettings> = {}): BrandingSettings => ({
  productName: 'Acme',
  brandColor: '#1a237e',
  loginMessage: 'Use your Acme account.',
  logoDark: {
    url: '/api/v1/branding/assets/logo-dark?v=aa',
    version: 'aa',
    mediaType: 'image/svg+xml',
  },
  logoLight: null,
  favicon: { url: '/api/v1/branding/assets/favicon?v=bb', version: 'bb', mediaType: 'image/png' },
  ...patch,
});

const fromFile = (file: string): BrandingItem => ({ source: 'FILE', file, error: null });

/** A folder setting every item but the light logo. */
export const brandingSetup = (patch: Partial<BrandingSetup> = {}): BrandingSetup => ({
  folder: '/etc/kanop/branding',
  folderError: null,
  branding: brandingSettings({
    logoDark: {
      url: '/api/v1/admin/branding/assets/logo-dark?v=aa',
      version: 'aa',
      mediaType: 'image/svg+xml',
    },
    favicon: {
      url: '/api/v1/admin/branding/assets/favicon?v=bb',
      version: 'bb',
      mediaType: 'image/png',
    },
  }),
  items: {
    productName: fromFile('branding.json'),
    brandColor: fromFile('branding.json'),
    loginMessage: fromFile('branding.json'),
    logoDark: fromFile('logo-dark.svg'),
    logoLight: { source: 'DEFAULT', file: null, error: null },
    favicon: fromFile('favicon.png'),
  },
  ignoredKeys: [],
  ...patch,
});

/** Never configured: the defaults the server answers before the first save. */
export const assistantSettings = (patch: Partial<AssistantSettings> = {}): AssistantSettings => ({
  provider: null,
  baseUrl: null,
  model: null,
  apiKeyStored: false,
  enabled: false,
  consent: null,
  allowedProjectIds: [],
  usageCap: null,
  usageUnit: 'REQUESTS',
  usagePeriod: 'MONTH',
  usage: { used: 0, periodStart: '2026-12-01T00:00:00Z', resetsAt: '2027-01-01T00:00:00Z' },
  ...patch,
});

/** Saved Anthropic settings with a key, consent for its origin, on. */
export const configuredAssistant = (patch: Partial<AssistantSettings> = {}): AssistantSettings =>
  assistantSettings({
    provider: 'ANTHROPIC',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-model',
    apiKeyStored: true,
    enabled: true,
    consent: {
      origin: 'https://api.anthropic.com',
      givenAt: '2026-11-30T10:00:00Z',
      givenBy: 'admin',
    },
    ...patch,
  });

export interface AdminTestBed {
  http: HttpTestingController;
  notify: Mock;
  confirm: Mock;
}

/** TestBed for the admin components: untranslated keys, stubbed dialogs and toasts. */
export async function configureAdminTest(
  component: Type<unknown>,
  providers: (Provider | EnvironmentProviders)[] = [],
): Promise<AdminTestBed> {
  const notify = vi.fn((..._args: unknown[]) => of(null));
  const confirm = vi.fn((..._args: unknown[]) => of(true));
  await TestBed.configureTestingModule({
    imports: [
      component,
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTaiga(),
      { provide: TuiDialogService, useValue: { open: confirm } },
      { provide: TuiNotificationService, useValue: { open: notify } },
      ...providers,
    ],
  }).compileComponents();
  return { http: TestBed.inject(HttpTestingController), notify, confirm };
}

export function byTestId(root: Element, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

/** An upgraded instance: both switches on, nothing forced by the configuration. */
export const programmaticAccess = (patch: Partial<ProgrammaticAccess> = {}): ProgrammaticAccess => ({
  personalTokensEnabled: true,
  personalTokensLockedBy: null,
  mcpEnabled: true,
  mcpLockedBy: null,
  activePersonalTokens: 4,
  activeMcpTokens: 1,
  ...patch,
});
