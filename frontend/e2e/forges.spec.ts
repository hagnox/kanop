// SPDX-License-Identifier: AGPL-3.0-only
import { createHmac } from 'node:crypto';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { Page, request as playwrightRequest } from '@playwright/test';
import { Api, TestProject, dialog, expect, openAs, pickOption, test, uniq, app } from './fixtures';

const REPOSITORY = 'kanop-e2e/backend';
/** The only GitLab user the stub knows, with its account id. */
const GITLAB_LOGIN = 'dev-e2e';
const GITLAB_USER_ID = 77;

interface Connection {
  id: number;
  type: string;
  hasApiCredential: boolean;
  hasWebhookSecret: boolean;
}

interface DevLink {
  kind: string;
  externalKey: string;
  verified: boolean;
}

/** A GitLab API that knows one repository, on 127.0.0.1 (allowed, over http, in the e2e server). */
let gitlab: Server;
let gitlabUrl: string;

test.beforeAll(async () => {
  gitlab = createServer((req, res) => {
    if (req.method === 'GET' && req.url === `/api/v4/projects/${encodeURIComponent(REPOSITORY)}`) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 41,
          path_with_namespace: REPOSITORY,
          default_branch: 'main',
          web_url: `${gitlabUrl}/${REPOSITORY}`,
        }),
      );
      return;
    }
    // ... and as Bitbucket Cloud (API 2.0).
    if (req.method === 'GET' && req.url === `/2.0/repositories/${REPOSITORY}`) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          uuid: '{4c1d2e3f-0a1b-4c2d-9e3f-5a6b7c8d9e0f}',
          full_name: REPOSITORY,
          mainbranch: { name: 'main' },
          links: { html: { href: `${gitlabUrl}/${REPOSITORY}` } },
        }),
      );
      return;
    }
    // The same stub answers as a Forgejo server (API v1).
    if (req.method === 'GET' && req.url === `/api/v1/repos/${REPOSITORY}`) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 42,
          full_name: REPOSITORY,
          default_branch: 'main',
          html_url: `${gitlabUrl}/${REPOSITORY}`,
        }),
      );
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/api/v4/users?username=')) {
      const login = new URL(req.url, 'http://stub').searchParams.get('username');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify(
          login === GITLAB_LOGIN ? [{ id: GITLAB_USER_ID, username: GITLAB_LOGIN }] : [],
        ),
      );
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => gitlab.listen(0, '127.0.0.1', resolve));
  gitlabUrl = `http://127.0.0.1:${(gitlab.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise((resolve) => gitlab.close(resolve));
});

const settingsUrl = (project: TestProject) => `/projects/${project.id}/settings/repositories`;
const connectionsUrl = (project: TestProject) => `/api/v1/projects/${project.id}/scm/connections`;

async function onlyConnection(api: Api, project: TestProject): Promise<Connection> {
  const connections = await api.get<Connection[]>(connectionsUrl(project));
  expect(connections).toHaveLength(1);
  return connections[0];
}

async function expectBadges(page: Page, id: number, token: RegExp, secret: RegExp) {
  await expect(page.getByTestId(`kn-scm-connection-${id}-credential`)).toHaveText(token);
  await expect(page.getByTestId(`kn-scm-connection-${id}-secret`)).toHaveText(secret);
}

test.describe('forge connections', () => {
  test('the forge picked in the form is the type of the saved connection, for each forge', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, settingsUrl(project));
    await page.getByTestId('kn-scm-new').click();
    const type = page.getByTestId('kn-scm-form-type-select');
    await expect(type).toHaveValue('GitHub');
    for (const forge of ['GitLab', 'Gitea', 'Forgejo', 'Bitbucket Cloud', 'GitHub', 'Gitea']) {
      await pickOption(page, 'kn-scm-form-type-select', forge);
      await expect(type).toHaveValue(forge);
    }
    await page.getByTestId('kn-scm-form-name-input').fill('Company Gitea');
    await page.getByTestId('kn-scm-form-base-url-input').fill(gitlabUrl);
    await page.getByTestId('kn-scm-form-secret-input').fill('e2e-only-webhook-secret-08');
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(page.getByTestId('kn-scm-connection-form')).toHaveCount(0);
    expect(await onlyConnection(owner.api, project)).toMatchObject({ type: 'GITEA' });
  });

  test('a new address deletes the stored secrets after a confirmation and asks for them again', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, settingsUrl(project));

    await page.getByTestId('kn-scm-new').click();
    await pickOption(page, 'kn-scm-form-type-select', 'GitLab');
    await expect(page.getByTestId('kn-scm-form-type-select')).toHaveValue('GitLab');
    await page.getByTestId('kn-scm-form-name-input').fill('Company GitLab');
    await page.getByTestId('kn-scm-form-base-url-input').fill(gitlabUrl);
    await page.getByTestId('kn-scm-form-credential-input').fill('glpat-e2e-only-0001');
    await page.getByTestId('kn-scm-form-secret-input').fill('e2e-only-webhook-secret-01');
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(page.getByTestId('kn-scm-connection-form')).toHaveCount(0);
    const { id } = await onlyConnection(owner.api, project);
    await expectBadges(page, id, /API token set/, /Webhook secret set/);

    await page.getByTestId(`kn-scm-connection-${id}-edit`).click();
    await expect(page.getByTestId('kn-scm-form-address-warning')).toHaveCount(0);
    await page.getByTestId('kn-scm-form-base-url-input').fill(`${gitlabUrl}/gitlab`);
    await expect(page.getByTestId('kn-scm-form-address-warning')).toContainText(
      'deletes the stored API token and webhook secret',
    );
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(dialog(page)).toContainText('Change the address of Company GitLab?');
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    expect((await onlyConnection(owner.api, project)).hasApiCredential).toBe(true);

    await page.getByTestId('kn-scm-form-save-button').click();
    await dialog(page).getByRole('button', { name: 'Change the address' }).click();
    await expect(page.getByTestId('kn-scm-form-reenter')).toContainText('Enter them again');
    await expectBadges(page, id, /No API token/, /No webhook secret/);
    expect(await onlyConnection(owner.api, project)).toMatchObject({
      hasApiCredential: false,
      hasWebhookSecret: false,
    });

    await page.reload();
    await expectBadges(page, id, /No API token/, /No webhook secret/);
    await page.getByTestId(`kn-scm-connection-${id}-edit`).click();
    await expect(page.getByTestId('kn-scm-form-reenter')).toHaveCount(0);
    await page.getByTestId('kn-scm-form-secret-input').fill('e2e-only-webhook-secret-02');
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(page.getByTestId('kn-scm-connection-form')).toHaveCount(0);
    await expectBadges(page, id, /No API token/, /Webhook secret set/);
  });
});

test.describe('development links', () => {
  test('a commit of an author who is not a member is marked unverified', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const secret = 'e2e-only-webhook-secret-03';
    const connection = await owner.api.post<Connection>(connectionsUrl(project), {
      type: 'GITLAB',
      name: 'GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: secret,
    });
    await owner.api.post(`/api/v1/projects/${project.id}/scm/repositories`, {
      connectionId: connection.id,
      fullPath: REPOSITORY,
    });

    const reference = `${project.pkey}-${story.uid}`;
    const memberSha = 'a'.repeat(40);
    const outsiderSha = 'b'.repeat(40);
    const commit = (id: string, name: string, email: string) => ({
      id,
      message: `${reference} ${uniq('change')}`,
      timestamp: '2026-11-16T10:00:00Z',
      url: `${gitlabUrl}/${REPOSITORY}/-/commit/${id}`,
      author: { name, email },
    });
    const webhook = await playwrightRequest.newContext({ baseURL });
    const sent = await webhook.post(app(`/api/v1/scm/webhooks/${connection.id}`), {
      headers: { 'X-Gitlab-Event': 'Push Hook', 'X-Gitlab-Token': secret },
      data: {
        object_kind: 'push',
        ref: `refs/heads/main`,
        before: '1'.repeat(40),
        after: outsiderSha,
        user_name: 'Owner',
        user_email: owner.user.email,
        project: { path_with_namespace: REPOSITORY, web_url: `${gitlabUrl}/${REPOSITORY}` },
        commits: [
          commit(memberSha, 'Owner', owner.user.email),
          commit(outsiderSha, 'Olga Outsider', 'olga@outside.example.test'),
        ],
      },
    });
    expect(sent.status()).toBe(202);
    await webhook.dispose();
    await expect
      .poll(
        async () =>
          (
            await owner.api.get<DevLink[]>(
              `/api/v1/projects/${project.id}/scm/stories/${story.id}/dev-links`,
            )
          )
            .map((link) => `${link.externalKey.slice(0, 7)}:${link.verified}`)
            .sort(),
        { timeout: 20_000 },
      )
      .toEqual(['aaaaaaa:true', 'bbbbbbb:false']);

    await openAs(
      page,
      owner.api,
      `/projects/${project.id}/backlog?story=${story.id}&tab=development`,
    );
    const panel = page.getByTestId('kn-story-detail-tab-panel-development');
    const outsiderRow = panel.locator('li', { hasText: 'bbbbbbb' });
    const memberRow = panel.locator('li', { hasText: 'aaaaaaa' });
    await expect(outsiderRow.locator('[data-testid$="-unverified"]')).toHaveText(/Unverified/);
    await expect(memberRow).toBeVisible();
    await expect(memberRow.locator('[data-testid$="-unverified"]')).toHaveCount(0);
    await outsiderRow.locator('[data-testid$="-unverified"]').hover();
    await expect(page.locator('tui-hint')).toContainText('may come from an outside contributor');

    await page.reload();
    await expect(outsiderRow.locator('[data-testid$="-unverified"]')).toBeVisible();
    await expect(memberRow.locator('[data-testid$="-unverified"]')).toHaveCount(0);
  });
});

test.describe('forge accounts', () => {
  test('a member links a GitLab account in the settings, the Scrum Master confirms it, and the merge request is verified', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const story = await owner.api.createStory(project.id);
    const secret = 'e2e-only-webhook-secret-04';
    const connection = await owner.api.post<Connection>(connectionsUrl(project), {
      type: 'GITLAB',
      name: 'Company GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: secret,
    });
    await owner.api.post(`/api/v1/projects/${project.id}/scm/repositories`, {
      connectionId: connection.id,
      fullPath: REPOSITORY,
    });
    const row = `kn-forge-account-${connection.id}`;

    await openAs(page, member.api, '/projects');
    await page.getByTestId('kn-shell-user-menu-button').click();
    await page.getByTestId('kn-shell-settings-button').click();
    await page.getByTestId('kn-settings-nav-forges').click();
    await expect(page).toHaveURL(/\/settings\/forges$/);
    await expect(page.getByTestId(`${row}-connection`)).toHaveText('Company GitLab');
    await expect(page.getByTestId(`${row}-project`)).toContainText(project.pkey);

    await page.getByTestId(`${row}-login-input`).fill('ghost-e2e');
    await page.getByTestId(`${row}-link-button`).click();
    await expect(page.getByTestId(`${row}-login-error`)).toContainText(
      'The forge has no account with this login',
    );
    await page.getByTestId(`${row}-login-input`).fill(GITLAB_LOGIN);
    await page.getByTestId(`${row}-link-button`).click();
    await expect(page.getByTestId(`${row}-login`)).toHaveText(GITLAB_LOGIN);
    await expect(page.getByTestId(`${row}-pending`)).toHaveText(/Waiting for confirmation/);
    await page.reload();
    await expect(page.getByTestId(`${row}-pending`)).toBeVisible();

    await openAs(page, owner.api, settingsUrl(project));
    const toggle = page.getByTestId(`kn-scm-connection-${connection.id}-accounts`);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const list = page.getByTestId(`kn-scm-accounts-${connection.id}-list`);
    await expect(list).toContainText(GITLAB_LOGIN);
    await expect(list).toContainText(member.user.username);
    await list.getByRole('button', { name: /^Confirm/ }).click();
    await expect(list.locator('[data-testid$="-confirmed"]')).toContainText('Confirmed by');
    await page.reload();
    await page.getByTestId(`kn-scm-connection-${connection.id}-accounts`).click();
    await expect(list.locator('[data-testid$="-confirmed"]')).toBeVisible();

    const webhook = await playwrightRequest.newContext({ baseURL });
    const sent = await webhook.post(app(`/api/v1/scm/webhooks/${connection.id}`), {
      headers: { 'X-Gitlab-Event': 'Merge Request Hook', 'X-Gitlab-Token': secret },
      data: {
        object_kind: 'merge_request',
        user: { id: GITLAB_USER_ID, name: 'Dev E2E', username: GITLAB_LOGIN, email: '[REDACTED]' },
        project: { path_with_namespace: REPOSITORY, web_url: `${gitlabUrl}/${REPOSITORY}` },
        object_attributes: {
          iid: 5,
          title: `${project.pkey}-${story.uid} ${uniq('change')}`,
          source_branch: 'feature/e2e',
          target_branch: 'main',
          state: 'opened',
          action: 'open',
          url: `${gitlabUrl}/${REPOSITORY}/-/merge_requests/5`,
          updated_at: '2026-11-17T10:00:00Z',
        },
      },
    });
    expect(sent.status()).toBe(202);
    await webhook.dispose();
    await expect
      .poll(
        async () =>
          (
            await owner.api.get<DevLink[]>(
              `/api/v1/projects/${project.id}/scm/stories/${story.id}/dev-links`,
            )
          ).map((link) => `${link.kind}:${link.verified}`),
        { timeout: 20_000 },
      )
      .toEqual(['REVIEW:true']);

    await openAs(page, member.api, '/settings/forges');
    await expect(page.getByTestId(`${row}-confirmed`)).toHaveText(/Confirmed/);
  });
});

// The rules are the forge-automation app: apps.spec.ts covers the project where it is off.
test.describe('automatic transitions', () => {
  test('the Product Owner enables the app and turns a rule on in the settings, a member pushes a branch and the Kanban story starts, with the push as the cause', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject({ type: 'KANBAN' });
    const story = await owner.api.createStory(project.id);
    await owner.api.acceptStory(project.id, story.id);
    const secret = 'e2e-only-webhook-secret-05';
    const connection = await owner.api.post<Connection>(connectionsUrl(project), {
      type: 'GITLAB',
      name: 'GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: secret,
    });
    await owner.api.post(`/api/v1/projects/${project.id}/scm/repositories`, {
      connectionId: connection.id,
      fullPath: REPOSITORY,
    });

    await openAs(page, owner.api, settingsUrl(project));
    await expect(page.getByTestId('kn-scm-rules-app-off')).toBeVisible();
    await page.getByTestId('kn-scm-rules-app-link').click();
    await page.getByTestId('kn-project-app-forge-automation-enable').click();
    await expect(page.getByTestId('kn-project-app-forge-automation-state')).toHaveText('On');
    await page.goto(app(settingsUrl(project)));
    const rule = page.getByTestId('kn-scm-rule-startStoryOnBranch');
    await expect(rule).not.toBeChecked();
    await expect(page.getByTestId('kn-scm-rules-save-button')).toBeDisabled();
    await rule.check();
    await page.getByTestId('kn-scm-rules-save-button').click();
    await expect(page.getByText('Automatic transitions saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('kn-scm-rule-startStoryOnBranch')).toBeChecked();
    await expect(page.getByTestId('kn-scm-rule-closeTasksOnMerge')).not.toBeChecked();

    const branch = `feature/${project.pkey}-${story.uid}-start`;
    const webhook = await playwrightRequest.newContext({ baseURL });
    const sent = await webhook.post(app(`/api/v1/scm/webhooks/${connection.id}`), {
      headers: { 'X-Gitlab-Event': 'Push Hook', 'X-Gitlab-Token': secret },
      data: {
        object_kind: 'push',
        ref: `refs/heads/${branch}`,
        before: '0'.repeat(40),
        after: 'c'.repeat(40),
        user_name: 'Owner',
        user_email: owner.user.email,
        project: { path_with_namespace: REPOSITORY, web_url: `${gitlabUrl}/${REPOSITORY}` },
        commits: [],
      },
    });
    expect(sent.status()).toBe(202);
    await webhook.dispose();
    await expect
      .poll(
        async () =>
          (
            await owner.api.get<{ state: string }>(
              `/api/v1/projects/${project.id}/stories/${story.id}`,
            )
          ).state,
        { timeout: 20_000 },
      )
      .toBe('IN_PROGRESS');

    await openAs(page, owner.api, `/projects/${project.id}/kanban`);
    await expect(
      page.getByTestId('kn-kanban-cell-IN_PROGRESS').getByTestId(`kn-kanban-story-${story.uid}`),
    ).toBeVisible();

    await openAs(page, owner.api, `/projects/${project.id}/kanban?story=${story.id}&tab=history`);
    const history = page.getByTestId('kn-story-detail-tab-panel-history');
    const cause = history.getByTestId('kn-item-history-cause');
    await expect(cause).toHaveText(`Automatic: branch created, ${REPOSITORY} ${branch}`);
    await page.reload();
    await expect(cause).toBeVisible();
  });
});

test.describe('issue sync', () => {
  test('the Product Owner turns the issue sync on in the repository row, an opened GitLab issue becomes a sandbox story and an edit renames it, then the sync is turned off', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const secret = 'e2e-only-webhook-secret-07';
    const connection = await owner.api.post<Connection>(connectionsUrl(project), {
      type: 'GITLAB',
      name: 'GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: secret,
    });
    const repository = await owner.api.post<{ id: number }>(
      `/api/v1/projects/${project.id}/scm/repositories`,
      { connectionId: connection.id, fullPath: REPOSITORY },
    );
    await owner.api.post(`/api/v1/projects/${project.id}/apps/issue-sync/enable`);

    await openAs(page, owner.api, settingsUrl(project));
    const toggle = page.getByTestId(`kn-scm-repository-${repository.id}-issue-sync`);
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await expect(page.getByText(`Issue sync turned on for ${REPOSITORY}.`)).toBeVisible();
    await page.reload();
    await expect(toggle).toBeChecked();

    const webhook = await playwrightRequest.newContext({ baseURL });
    const issue = (action: 'open' | 'update', title: string) =>
      webhook.post(app(`/api/v1/scm/webhooks/${connection.id}`), {
        headers: { 'X-Gitlab-Event': 'Issue Hook', 'X-Gitlab-Token': secret },
        data: {
          object_kind: 'issue',
          user: { username: 'rita' },
          project: { path_with_namespace: REPOSITORY, web_url: `${gitlabUrl}/${REPOSITORY}` },
          object_attributes: {
            iid: 12,
            title,
            description: 'Steps in the issue.',
            state: 'opened',
            confidential: false,
            action,
            url: `${gitlabUrl}/${REPOSITORY}/-/issues/12`,
          },
          labels: [],
        },
      });
    const sandbox = () =>
      owner.api
        .get<{ name: string }[]>(`/api/v1/projects/${project.id}/stories?bucket=SANDBOX`)
        .then((stories) => stories.map(({ name }) => name));
    expect((await issue('open', 'Search ignores accents')).status()).toBe(202);
    await expect.poll(sandbox, { timeout: 20_000 }).toEqual(['Search ignores accents']);
    expect((await issue('update', 'Search ignores accents and case')).status()).toBe(202);
    await expect.poll(sandbox, { timeout: 20_000 }).toEqual(['Search ignores accents and case']);
    await webhook.dispose();

    await page.reload();
    await toggle.uncheck();
    await expect(page.getByText(`Issue sync turned off for ${REPOSITORY}.`)).toBeVisible();
    await page.reload();
    await expect(toggle).not.toBeChecked();
  });
});

test.describe('CI status', () => {
  test('a failed GitLab pipeline shows on its merge request in the Development tab, with a link to the pipeline', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const secret = 'e2e-only-webhook-secret-06';
    const connection = await owner.api.post<Connection>(connectionsUrl(project), {
      type: 'GITLAB',
      name: 'GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: secret,
    });
    await owner.api.post(`/api/v1/projects/${project.id}/scm/repositories`, {
      connectionId: connection.id,
      fullPath: REPOSITORY,
    });
    const head = 'd'.repeat(40);
    const pipelineUrl = `${gitlabUrl}/${REPOSITORY}/-/pipelines/61`;
    const webhook = await playwrightRequest.newContext({ baseURL });
    const send = async (event: string, data: object) => {
      const sent = await webhook.post(app(`/api/v1/scm/webhooks/${connection.id}`), {
        headers: { 'X-Gitlab-Event': event, 'X-Gitlab-Token': secret },
        data,
      });
      expect(sent.status()).toBe(202);
    };
    const gitlabProject = {
      path_with_namespace: REPOSITORY,
      web_url: `${gitlabUrl}/${REPOSITORY}`,
    };
    await send('Merge Request Hook', {
      object_kind: 'merge_request',
      user: { name: 'Owner', email: owner.user.email },
      project: gitlabProject,
      object_attributes: {
        iid: 9,
        title: `${project.pkey}-${story.uid} ${uniq('change')}`,
        source_branch: 'feature/ci',
        target_branch: 'main',
        state: 'opened',
        action: 'open',
        url: `${gitlabUrl}/${REPOSITORY}/-/merge_requests/9`,
        updated_at: '2026-11-17T10:00:00Z',
        last_commit: { id: head },
      },
    });
    const ciOfReview = async () =>
      (
        await owner.api.get<(DevLink & { ci: { status: string } | null })[]>(
          `/api/v1/projects/${project.id}/scm/stories/${story.id}/dev-links`,
        )
      ).map((link) => `${link.kind}:${link.ci?.status ?? 'none'}`);
    await expect.poll(ciOfReview, { timeout: 20_000 }).toEqual(['REVIEW:none']);
    for (const status of ['running', 'failed']) {
      await send('Pipeline Hook', {
        object_kind: 'pipeline',
        project: gitlabProject,
        object_attributes: { id: 61, sha: head, status, url: pipelineUrl },
      });
    }
    await webhook.dispose();
    await expect.poll(ciOfReview, { timeout: 20_000 }).toEqual(['REVIEW:FAILED']);

    await openAs(
      page,
      owner.api,
      `/projects/${project.id}/backlog?story=${story.id}&tab=development`,
    );
    const panel = page.getByTestId('kn-story-detail-tab-panel-development');
    const ci = panel.locator('[data-testid$="-ci"]');
    await expect(ci).toHaveText(/CI failed/);
    await expect(ci).toHaveAttribute('href', pipelineUrl);
    await expect(ci).toHaveAttribute('rel', 'noopener noreferrer');
    await page.reload();
    await expect(ci).toHaveText(/CI failed/);
  });
});

test.describe('release tags', () => {
  test('a tag v1.2.0 links to release 1.2.0 and shows in the release details, with a link to the forge', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id, { name: '1.2.0' });
    const secret = 'e2e-only-webhook-secret-07';
    const connection = await owner.api.post<Connection>(connectionsUrl(project), {
      type: 'GITLAB',
      name: 'GitLab',
      baseUrl: gitlabUrl,
      webhookSecret: secret,
    });
    await owner.api.post(`/api/v1/projects/${project.id}/scm/repositories`, {
      connectionId: connection.id,
      fullPath: REPOSITORY,
    });
    const webhook = await playwrightRequest.newContext({ baseURL });
    const sent = await webhook.post(app(`/api/v1/scm/webhooks/${connection.id}`), {
      headers: { 'X-Gitlab-Event': 'Tag Push Hook', 'X-Gitlab-Token': secret },
      data: {
        object_kind: 'tag_push',
        ref: 'refs/tags/v1.2.0',
        before: '0'.repeat(40),
        after: 'e'.repeat(40),
        checkout_sha: 'e'.repeat(40),
        project: { path_with_namespace: REPOSITORY, web_url: `${gitlabUrl}/${REPOSITORY}` },
        commits: [],
      },
    });
    expect(sent.status()).toBe(202);
    await webhook.dispose();
    await expect
      .poll(
        async () =>
          (
            await owner.api.get<{ name: string }[]>(
              `/api/v1/projects/${project.id}/scm/release-tags?releaseId=${release.id}`,
            )
          ).map((tag) => tag.name),
        { timeout: 20_000 },
      )
      .toEqual(['v1.2.0']);

    await openAs(page, owner.api, `/projects/${project.id}/planning?release=${release.id}`);
    const tags = page.getByTestId('kn-release-detail-tags');
    const link = tags.getByRole('link', { name: 'Open the tag v1.2.0 on the forge' });
    await expect(link).toHaveAttribute('href', `${gitlabUrl}/${REPOSITORY}/-/tags/v1.2.0`);
    await expect(tags).toContainText(REPOSITORY);
    await page.reload();
    await expect(link).toBeVisible();
  });
});

test.describe('Gitea and Forgejo', () => {
  test('a Forgejo connection needs its server address, shows the Forgejo webhook steps and receives a signed push', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const secret = 'e2e-only-webhook-secret-07';
    await openAs(page, owner.api, settingsUrl(project));

    await page.getByTestId('kn-scm-new').click();
    await pickOption(page, 'kn-scm-form-type-select', 'Forgejo');
    await expect(page.getByTestId('kn-scm-form-type-select')).toHaveValue('Forgejo');
    await expect(page.getByTestId('kn-scm-form-base-url-hint')).toContainText(
      'Web address of your server',
    );
    await page.getByTestId('kn-scm-form-name-input').fill('Company Forgejo');
    await page.getByTestId('kn-scm-form-credential-input').fill('e2e-only-forgejo-token');
    await page.getByTestId('kn-scm-form-secret-input').fill(secret);
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(page.getByTestId('kn-scm-form-base-url-error')).toContainText(/required/i);
    await page.getByTestId('kn-scm-form-base-url-input').fill(gitlabUrl);
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(page.getByTestId('kn-scm-connection-form')).toHaveCount(0);
    const { id } = await onlyConnection(owner.api, project);
    await expect(page.getByTestId(`kn-scm-connection-${id}-base-url`)).toHaveText(gitlabUrl);

    await page.getByTestId(`kn-scm-connection-${id}-setup`).click();
    await expect(page.getByTestId(`kn-scm-connection-${id}-webhook-steps`)).toContainText(
      'choose Forgejo',
    );
    await expect(page.getByTestId(`kn-scm-connection-${id}-webhook-steps`)).toContainText(
      'Workflow run event',
    );
    await expect(page.getByTestId(`kn-scm-connection-${id}-webhook-local`)).toContainText(
      'ALLOWED_HOST_LIST',
    );

    await pickOption(page, 'kn-scm-link-connection-select', 'Company Forgejo');
    await page.getByTestId('kn-scm-link-path-input').fill(REPOSITORY);
    await page.getByTestId('kn-scm-link-button').click();
    await expect(page.getByTestId('kn-scm-repositories-list')).toContainText(REPOSITORY);

    await page.reload();
    await expect(page.getByTestId(`kn-scm-connection-${id}-name`)).toHaveText('Company Forgejo');
    await expect(page.getByTestId('kn-scm-repositories-list')).toContainText(REPOSITORY);

    const branch = `feature/${project.pkey}-${story.uid}-forgejo`;
    const sha = 'c'.repeat(40);
    const body = JSON.stringify({
      ref: `refs/heads/${branch}`,
      before: '0'.repeat(40),
      after: sha,
      commits: [],
      repository: { full_name: REPOSITORY, html_url: `${gitlabUrl}/${REPOSITORY}` },
      sender: { id: 5, login: 'dev-e2e' },
    });
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const webhook = await playwrightRequest.newContext({ baseURL });
    const forged = await webhook.post(app(`/api/v1/scm/webhooks/${id}`), {
      headers: {
        'Content-Type': 'application/json',
        'X-Forgejo-Event': 'push',
        'X-Hub-Signature-256': `sha256=${'0'.repeat(64)}`,
      },
      data: body,
    });
    expect(forged.status()).toBe(401);
    const sent = await webhook.post(app(`/api/v1/scm/webhooks/${id}`), {
      headers: {
        'Content-Type': 'application/json',
        'X-Forgejo-Event': 'push',
        'X-Gitea-Event': 'push',
        'X-Forgejo-Delivery': uniq('delivery'),
        'X-Hub-Signature-256': `sha256=${signature}`,
      },
      data: body,
    });
    expect(sent.status()).toBe(202);
    await webhook.dispose();

    await openAs(
      page,
      owner.api,
      `/projects/${project.id}/backlog?story=${story.id}&tab=development`,
    );
    const panel = page.getByTestId('kn-story-detail-tab-panel-development');
    const row = panel.locator('li', { hasText: branch });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row.locator('[data-testid$="-forge"]')).toHaveAttribute('aria-label', 'Forgejo');
    await expect(row.locator('[data-testid$="-open"]')).toHaveAttribute(
      'href',
      `${gitlabUrl}/${REPOSITORY}/src/branch/${branch}`,
    );
    await page.reload();
    await expect(row).toBeVisible();
  });
});

test.describe('Bitbucket Cloud', () => {
  test('a Bitbucket Cloud connection shows its webhook steps and receives a push signed under X-Hub-Signature', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const story = await owner.api.createStory(project.id);
    const secret = 'e2e-only-webhook-secret-09';
    await openAs(page, owner.api, settingsUrl(project));

    await page.getByTestId('kn-scm-new').click();
    await pickOption(page, 'kn-scm-form-type-select', 'Bitbucket Cloud');
    await expect(page.getByTestId('kn-scm-form-type-select')).toHaveValue('Bitbucket Cloud');
    await page.getByTestId('kn-scm-form-name-input').fill('Team Bitbucket');
    // The stub stands in for bitbucket.org, whose API Kanop reaches at api.bitbucket.org/2.0.
    await page.getByTestId('kn-scm-form-base-url-input').fill(gitlabUrl);
    await page.getByTestId('kn-scm-form-credential-input').fill('e2e-only-bitbucket-token');
    await page.getByTestId('kn-scm-form-secret-input').fill(secret);
    await page.getByTestId('kn-scm-form-save-button').click();
    await expect(page.getByTestId('kn-scm-connection-form')).toHaveCount(0);
    const { id } = await onlyConnection(owner.api, project);

    await page.getByTestId(`kn-scm-connection-${id}-setup`).click();
    const steps = page.getByTestId(`kn-scm-connection-${id}-webhook-steps`);
    await expect(steps).toContainText('Repository settings, Webhooks');
    await expect(steps).toContainText('Build status created');

    await pickOption(page, 'kn-scm-link-connection-select', 'Team Bitbucket');
    await page.getByTestId('kn-scm-link-path-input').fill(REPOSITORY);
    await page.getByTestId('kn-scm-link-button').click();
    await expect(page.getByTestId('kn-scm-repositories-list')).toContainText(REPOSITORY);

    const branch = `feature/${project.pkey}-${story.uid}-bitbucket`;
    const body = JSON.stringify({
      actor: { account_id: '557058:e2e', nickname: 'dev-e2e', display_name: 'Dev E2E' },
      repository: {
        full_name: REPOSITORY,
        links: { html: { href: `${gitlabUrl}/${REPOSITORY}` } },
      },
      push: {
        changes: [
          {
            new: { type: 'branch', name: branch, target: { hash: 'd'.repeat(40) } },
            old: null,
            created: true,
            closed: false,
            commits: [],
            truncated: false,
          },
        ],
      },
    });
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const webhook = await playwrightRequest.newContext({ baseURL });
    const github = await webhook.post(app(`/api/v1/scm/webhooks/${id}`), {
      headers: {
        'Content-Type': 'application/json',
        'X-Event-Key': 'repo:push',
        'X-Hub-Signature-256': `sha256=${signature}`,
      },
      data: body,
    });
    expect(github.status()).toBe(401);
    const sent = await webhook.post(app(`/api/v1/scm/webhooks/${id}`), {
      headers: {
        'Content-Type': 'application/json',
        'X-Event-Key': 'repo:push',
        'X-Request-UUID': `{${uniq('delivery')}}`,
        'X-Hub-Signature': `sha256=${signature}`,
      },
      data: body,
    });
    expect(sent.status()).toBe(202);
    await webhook.dispose();

    await openAs(
      page,
      owner.api,
      `/projects/${project.id}/backlog?story=${story.id}&tab=development`,
    );
    const panel = page.getByTestId('kn-story-detail-tab-panel-development');
    const row = panel.locator('li', { hasText: branch });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row.locator('[data-testid$="-forge"]')).toHaveAttribute(
      'aria-label',
      'Bitbucket Cloud',
    );
    await expect(row.locator('[data-testid$="-open"]')).toHaveAttribute(
      'href',
      `${gitlabUrl}/${REPOSITORY}/branch/${branch}`,
    );
    await page.reload();
    await expect(row).toBeVisible();
  });
});
