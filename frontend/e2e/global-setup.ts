// SPDX-License-Identifier: AGPL-3.0-only
import { request, type FullConfig } from '@playwright/test';
import { Api } from './fixtures';

/**
 * A new installation starts with personal access tokens and the MCP server off. The specs run against such a fresh
 * server but expect the access of an instance that has them on (tokens, command line, MCP clients).
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const urls = [config.projects[0].use.baseURL, process.env['KANOP_E2E_BRANDED_URL']].filter(
    (url): url is string => !!url,
  );
  for (const baseURL of urls) {
    const ctx = await request.newContext({ baseURL });
    try {
      const admin = new Api(ctx);
      await admin.login('e2e.admin', process.env['KANOP_ADMIN_PASSWORD']!);
      await admin.put('/api/v1/admin/programmatic-access', { personalTokensEnabled: true, mcpEnabled: true });
    } finally {
      await ctx.dispose();
    }
  }
}
