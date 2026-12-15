// SPDX-License-Identifier: AGPL-3.0-only
import { CliError } from './errors.js';
import type { McpClient, Tool } from './mcp.js';
import { resultData } from './output.js';

const CURRENT_TOKEN_TOOL = 'get_current_token';

interface LimitProject {
  pkey?: unknown;
  archived?: unknown;
}

interface CurrentToken {
  level?: unknown;
  projects?: unknown;
}

/** `level` and `projects` lines of whoami; empty on a server without the tool or when the token cannot be read. */
export async function limitLines(client: McpClient, tools: Tool[]): Promise<string[]> {
  const token = await currentToken(client, tools);
  if (!token) {
    return [];
  }
  return [`level\t${token.level === 'READ' ? 'read only' : 'read and write'}`, `projects\t${projectsText(token.projects)}`];
}

/**
 * Adds to a refusal what the token itself changes: a read-only token is told how to get one that writes, a
 * project-limited one which projects it reaches, since a project outside them answers like a missing one.
 */
export async function explainRefusal(error: CliError, client: McpClient): Promise<CliError> {
  if (error.code === 'TOKEN_READ_ONLY') {
    return withHint(error, 'this token only reads; create a read and write token in Settings > My account > Access tokens and log in with it');
  }
  if (error.code !== 'PROJECT_NOT_FOUND' && !limitedToProjects(error)) {
    return error;
  }
  const token = await currentToken(client);
  if (!token || !Array.isArray(token.projects)) {
    return error;
  }
  return withHint(error, `this token only reaches ${projectsText(token.projects)}; kanop whoami shows its limits`);
}

const LIMITED_TO_PROJECTS = 'This access token is limited to some projects';

/** Only this FORBIDDEN comes from the token; any other one is the user's role and the token's projects do not explain it. */
function limitedToProjects(error: CliError): boolean {
  return error.code === 'FORBIDDEN' && (error.message ?? '').includes(LIMITED_TO_PROJECTS);
}

function withHint(error: CliError, hint: string): CliError {
  return new CliError(error.code, error.message ? `${error.message} (${hint})` : hint, error.exitCode);
}

function projectsText(projects: unknown): string {
  if (!Array.isArray(projects)) {
    return 'all';
  }
  if (projects.length === 0) {
    return 'no project left';
  }
  return (projects as LimitProject[])
    .map((project) => `${String(project.pkey)}${project.archived === true ? ' (archived)' : ''}`)
    .join(', ');
}

/** Without `tools` the tool is just tried; a failure here never hides the answer it would explain. */
async function currentToken(client: McpClient, tools?: Tool[]): Promise<CurrentToken | null> {
  if (tools && !tools.some((tool) => tool.name === CURRENT_TOKEN_TOOL)) {
    return null;
  }
  try {
    const data = resultData(await client.callTool(CURRENT_TOKEN_TOOL, {}));
    return typeof data === 'object' && data !== null ? (data as CurrentToken) : null;
  } catch {
    return null;
  }
}
