// SPDX-License-Identifier: AGPL-3.0-only
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { Api, TestProject, app, dialog, expect, notification, openAs, test } from './fixtures';

const REPOSITORY = 'kanop-e2e/issues';
const PROJECT_PATH = `/api/v4/projects/${encodeURIComponent(REPOSITORY)}`;

interface StubIssue {
  id: number;
  iid: number;
  title: string;
  description: string | null;
  state: 'opened' | 'closed';
  labels: string[];
  author: { username: string };
  web_url: string;
  created_at: string;
}

interface ImportResult {
  number: number;
  status: string;
}

let gitlab: Server;
let gitlabUrl: string;

const ISSUES: StubIssue[] = [];

function issue(
  iid: number,
  title: string,
  labels: string[],
  description: string | null,
): StubIssue {
  return {
    id: 5000 + iid,
    iid,
    title,
    description,
    state: 'opened',
    labels,
    author: { username: 'reporter' },
    web_url: `${gitlabUrl}/${REPOSITORY}/-/issues/${iid}`,
    created_at: '2026-11-18T09:00:00.000Z',
  };
}

function json(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

/** A GitLab API with one repository and its open issues, on 127.0.0.1 (allowed over http in e2e). */
function answer(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', 'http://stub');
  const path = req.url?.split('?')[0] ?? '';
  if (req.method !== 'GET') {
    res.writeHead(405).end();
    return;
  }
  if (path === PROJECT_PATH) {
    json(res, 200, {
      id: 42,
      path_with_namespace: REPOSITORY,
      default_branch: 'main',
      web_url: `${gitlabUrl}/${REPOSITORY}`,
    });
    return;
  }
  if (path === `${PROJECT_PATH}/issues`) {
    const label = url.searchParams.get('labels');
    const items = ISSUES.filter((item) => label === null || item.labels.includes(label));
    json(res, 200, items, { 'X-Next-Page': '' });
    return;
  }
  const prefix = `${PROJECT_PATH}/issues/`;
  const found = path.startsWith(prefix)
    ? ISSUES.find((item) => String(item.iid) === path.slice(prefix.length))
    : undefined;
  if (found) {
    json(res, 200, found);
    return;
  }
  res.writeHead(404).end();
}

test.beforeAll(async () => {
  gitlab = createServer(answer);
  await new Promise<void>((resolve) => gitlab.listen(0, '127.0.0.1', resolve));
  gitlabUrl = `http://127.0.0.1:${(gitlab.address() as AddressInfo).port}`;
  ISSUES.push(
    issue(
      7,
      'Login fails with a long password',
      ['bug', 'auth'],
      'Steps to reproduce:\n1. type 80 characters',
    ),
    issue(8, 'Export the backlog as CSV', ['feature'], null),
    issue(9, '<b>Not bold</b> & not a tag', ['ux'], '<script>alert(1)</script>'),
  );
});

test.afterAll(async () => {
  await new Promise((resolve) => gitlab.close(resolve));
});

async function linkRepository(api: Api, project: TestProject): Promise<number> {
  const connection = await api.post<{ id: number }>(
    `/api/v1/projects/${project.id}/scm/connections`,
    {
      type: 'GITLAB',
      name: 'GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: 'e2e-only-webhook-secret-issues',
    },
  );
  const repository = await api.post<{ id: number }>(
    `/api/v1/projects/${project.id}/scm/repositories`,
    {
      connectionId: connection.id,
      fullPath: REPOSITORY,
    },
  );
  return repository.id;
}

test.describe('issue import', () => {
  test('the Product Owner imports forge issues into the sandbox once, the story links to its issue', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await linkRepository(owner.api, project);
    await owner.api.createTags(project.id, ['auth', 'bug']);

    await openAs(page, owner.api, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-page-menu-button').click();
    await page.getByTestId('kn-project-backlog-import-issues-button').click();
    const modal = dialog(page);
    await expect(modal.getByTestId('kn-issue-import-issue-7')).toBeVisible();
    await expect(modal.getByTestId('kn-issue-import-issue-9-title')).toHaveText(
      '<b>Not bold</b> & not a tag',
    );
    await expect(modal.locator('b')).toHaveCount(0);

    await modal.getByTestId('kn-issue-import-label-input').fill('bug');
    await modal.getByTestId('kn-issue-import-label-input').press('Enter');
    await expect(modal.getByTestId('kn-issue-import-issue-8')).toHaveCount(0);
    await modal.getByTestId('kn-issue-import-issue-7-checkbox').check();
    await modal.getByTestId('kn-issue-import-label-input').fill('');
    await modal.getByTestId('kn-issue-import-label-input').press('Enter');
    await modal.getByTestId('kn-issue-import-issue-9-checkbox').check();
    await expect(modal.getByTestId('kn-issue-import-selected')).toHaveText(/2 selected/);
    await modal.getByTestId('kn-issue-import-submit-button').click();

    await expect(notification(page, '2 stories created')).toBeVisible();
    await expect(modal).toHaveCount(0);
    await expect(page.getByTestId('kn-project-backlog-view-sandbox')).toHaveText(/\(2\)/);

    const stories = await owner.api.get<
      { id: number; uid: number; name: string; type: string; tags: string[] }[]
    >(`/api/v1/projects/${project.id}/stories?bucket=SANDBOX`);
    const defect = stories.find((story) => story.name === 'Login fails with a long password')!;
    expect(defect.type).toBe('DEFECT');
    expect(defect.tags).toEqual(['auth', 'bug']);

    await page.goto(app(`/projects/${project.id}/backlog?story=${defect.id}&tab=development`));
    await expect(page.getByTestId('kn-dev-links-group-ISSUE')).toBeVisible();
    await expect(page.getByTestId('kn-dev-links-group-ISSUE')).toContainText('#7');
    await page.reload();
    await expect(page.getByTestId('kn-dev-links-group-ISSUE')).toContainText('#7');

    await page.goto(app(`/projects/${project.id}/backlog`));
    await page.getByTestId('kn-page-menu-button').click();
    await page.getByTestId('kn-project-backlog-import-issues-button').click();
    await expect(modal.getByTestId('kn-issue-import-issue-7-imported')).toHaveText(
      new RegExp(`Imported as ${project.pkey}-${defect.uid}`),
    );
    await expect(modal.getByTestId('kn-issue-import-issue-7-checkbox')).toBeDisabled();
    await modal.getByTestId('kn-issue-import-cancel-button').click();
    await expect(modal).toHaveCount(0);
  });

  test('a team member gets no import action and the server refuses the call', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    const repositoryId = await linkRepository(owner.api, project);
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);

    await openAs(page, member.api, `/projects/${project.id}/backlog`);
    await expect(page.getByTestId('kn-project-backlog-create-story-button')).toBeVisible();
    // The menu stays for Print; only the import entry is left out.
    await page.getByTestId('kn-page-menu-button').click();
    await expect(page.getByTestId('kn-project-backlog-print')).toBeVisible();
    await expect(page.getByTestId('kn-project-backlog-import-issues-button')).toHaveCount(0);

    const refused = await member.api.send(
      'POST',
      `/api/v1/projects/${project.id}/scm/repositories/${repositoryId}/issues/import`,
      { numbers: [7] },
    );
    expect(refused.status()).toBe(403);
    const results = await owner.api.post<ImportResult[]>(
      `/api/v1/projects/${project.id}/scm/repositories/${repositoryId}/issues/import`,
      { numbers: [7, 404] },
    );
    expect(results.map(({ number, status }) => `${number}:${status}`)).toEqual([
      '7:IMPORTED',
      '404:FAILED',
    ]);
  });
});
