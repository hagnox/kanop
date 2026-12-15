// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { writeBrandingFolder } from './e2e/branding-folder';
import { E2E_TIME_ZONE } from './e2e/time-zone';

function intFromEnv(name: string, fallback: number, max: number): number {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be a whole number from 1 to ${max}, got "${process.env[name]}".`);
  }
  return value;
}

// Runs from several worktrees at once each need their own port: Playwright stops when the port is taken.
const PORT = intFromEnv('KANOP_E2E_PORT', 8181, 65535);
// Several builds at once can slow the server start past the default.
const SERVER_TIMEOUT_SECONDS = intFromEnv('KANOP_E2E_SERVER_TIMEOUT', 120, 3600);

// Kanop under a sub-path (KANOP_BASE_PATH of the server), such as /kanop; empty or / = the root.
const BASE_PATH = (process.env['KANOP_E2E_BASE_PATH'] ?? '').replace(/\/+$/, '');
if (BASE_PATH && !/^(\/[A-Za-z0-9._~-]+)+$/.test(BASE_PATH)) {
  throw new Error(`KANOP_E2E_BASE_PATH must be a path such as /kanop, got "${BASE_PATH}".`);
}
// The specs name pages and API paths relative to it (fixtures.ts `app`), so it ends with '/'.
const BASE_URL = `http://localhost:${PORT}${BASE_PATH}/`;

// The branding specs run against a second server started with a branding folder, so that the first server keeps
// Kanop's own look for every other spec.
const BRANDED_PORT = intFromEnv('KANOP_E2E_BRANDED_PORT', PORT + 1, 65535);
const BRANDED_URL = `http://localhost:${BRANDED_PORT}${BASE_PATH}/`;
// Read by the specs (fixtures.ts `useBrandedServer`).
process.env['KANOP_E2E_BRANDED_URL'] = BRANDED_URL;

// Opt-in: draw.io on (KANOP_E2E_DRAWIO=1), at KANOP_E2E_DRAWIO_URL (default: docker/compose.drawio.yml). Off,
// docs-drawio.spec.ts checks that the editor shows no diagram button. Read by the specs.
const DRAWIO_URL =
  process.env['KANOP_E2E_DRAWIO'] === '1'
    ? (process.env['KANOP_E2E_DRAWIO_URL'] || 'http://localhost:8085').replace(/\/+$/, '')
    : '';
process.env['KANOP_E2E_DRAWIO_URL'] = DRAWIO_URL;

// Every worker loads this file again; only the main process, which starts the servers, writes the run's values.
const MAIN_PROCESS = !process.env['TEST_WORKER_INDEX'];

// Always generated, so that a password exported in the shell never reaches the traces; the workers inherit it.
if (MAIN_PROCESS) {
  process.env['KANOP_ADMIN_PASSWORD'] = randomBytes(18).toString('base64url');
}

const jar = readdirSync('../backend/target').find(
  (name) => /^kanop-backend-.*\.jar$/.test(name) && !name.endsWith('.original'),
);
if (!jar) {
  throw new Error('Backend jar not found in backend/target: build it with `mvn install` first.');
}

const server = (
  port: number,
  baseUrl: string,
  database: string,
  env: Record<string, string> = {},
) => ({
  command: `java -Xmx512m -jar ../backend/target/${jar} --server.port=${port} --server.address=127.0.0.1`,
  url: `${baseUrl}actuator/health`,
  timeout: SERVER_TIMEOUT_SECONDS * 1000,
  reuseExistingServer: false,
  env: {
    SPRING_DATASOURCE_URL: `jdbc:h2:mem:${database};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH`,
    SPRING_DATASOURCE_USERNAME: 'sa',
    KANOP_BASE_PATH: BASE_PATH || '/',
    // Under a base path the content security policy names this address: it must be the one the browser opens.
    KANOP_PUBLIC_URL: baseUrl.replace(/\/$/, ''),
    SPRING_DATASOURCE_PASSWORD: '',
    KANOP_DB_PASSWORD: '',
    KANOP_JWT_ALLOW_GENERATED_KEY: 'true',
    // Local plain-http instance whose specs create accounts: both are off by default.
    KANOP_COOKIE_SECURE: 'false',
    KANOP_REGISTRATION_ENABLED: 'true',
    KANOP_ADMIN_USERNAME: 'e2e.admin',
    KANOP_ADMIN_EMAIL: 'e2e.admin@example.test',
    KANOP_ADMIN_PASSWORD: process.env['KANOP_ADMIN_PASSWORD']!,
    // forges.spec.ts serves a GitLab API on 127.0.0.1 over plain http; the key lives for one run.
    KANOP_SCM_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    KANOP_SCM_ALLOWED_HOSTS: 'github.com,gitlab.com',
    KANOP_SCM_INTERNAL_HOSTS: 'http://127.0.0.1',
    KANOP_REPORTS_TIME_ZONE: E2E_TIME_ZONE,
    KANOP_DOCS_DRAWIO_URL: DRAWIO_URL,
    ...env,
  },
});

const brandingDir = resolve('target/e2e/branding');
if (MAIN_PROCESS) {
  writeBrandingFolder(brandingDir);
}
const servers = [
  server(PORT, BASE_URL, 'kanope2e'),
  server(BRANDED_PORT, BRANDED_URL, 'kanope2ebranded', { KANOP_BRANDING_DIR: brandingDir }),
];

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  outputDir: './target/e2e/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  workers: 2,
  reporter: [['list'], ['html', { outputFolder: 'target/e2e/report', open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    testIdAttribute: 'data-testid',
    trace: 'on-first-retry',
    locale: 'en-US',
    timezoneId: E2E_TIME_ZONE,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: servers,
});
