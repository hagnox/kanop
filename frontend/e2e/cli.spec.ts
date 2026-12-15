// SPDX-License-Identifier: AGPL-3.0-only
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, uniq } from './fixtures';

const cliDir = join(__dirname, '..', '..', 'cli');

/**
 * Runs the command line client's integration test against the packaged jar served for these
 * specs. Skipped when the client's dependencies are not installed (`npm ci` in `cli/`).
 */
test.describe('command line client', () => {
  test.skip(!existsSync(join(cliDir, 'node_modules')), 'cli dependencies not installed');

  test('drives the server with a personal access token and manages accounts without a browser', async ({
    newUser,
    adminApi,
    baseURL,
  }) => {
    const { api } = await newUser();
    const passwordless = uniq('cli');
    await adminApi.post('/api/v1/admin/users', {
      username: passwordless,
      email: `${passwordless}@example.test`,
      firstName: 'Cli',
      lastName: 'User',
    });
    await api.createProject();
    const { token } = await api.post<{ token: string }>('/api/v1/me/tokens', {
      name: uniq('cli'),
      scopes: ['kanop.mcp'],
      expiresInDays: 1,
    });

    const run = spawnSync('npx', ['vitest', 'run', 'test/integration.test.ts'], {
      cwd: cliDir,
      shell: process.platform === 'win32',
      encoding: 'utf8',
      timeout: 120_000,
      env: {
        ...process.env,
        KANOP_CLI_IT_URL: baseURL,
        KANOP_CLI_IT_TOKEN: token,
        KANOP_CLI_IT_ADMIN_USERNAME: 'e2e.admin',
        KANOP_CLI_IT_ADMIN_PASSWORD: process.env['KANOP_ADMIN_PASSWORD'],
        KANOP_CLI_IT_NEW_USER: passwordless,
      },
    });
    const output = `${run.stdout}\n${run.stderr}`;
    expect(run.status, output).toBe(0);
    expect(output).toMatch(/5 passed/);
  });
});
