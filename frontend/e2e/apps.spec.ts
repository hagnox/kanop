// SPDX-License-Identifier: AGPL-3.0-only
import { app, expect, notification, openAs, test } from './fixtures';

const settingsUrl = (projectId: number) => `/projects/${projectId}/settings/apps`;
const repositoriesUrl = (projectId: number) => `/projects/${projectId}/settings/repositories`;

test.describe('project apps', () => {
  test('the Product Owner sees the forge automation app off, and the rules point to Apps', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, settingsUrl(project.id));

    const apps = page.getByTestId('kn-project-apps');
    await expect(apps).toBeVisible();
    await expect(page.getByTestId('kn-project-app-forge-automation-name')).toHaveText(
      'Forge automation',
    );
    await expect(page.getByTestId('kn-project-app-forge-automation-state')).toHaveText('Off');
    await expect(page.getByTestId('kn-project-app-forge-automation-enable')).toBeVisible();
    // The link follows the documentation address the server is configured with (KANOP_DOCS_URL).
    const { docsUrl } = await owner.api.get<{ docsUrl: string }>('/api/v1/auth/config');
    await expect(page.getByTestId('kn-project-app-forge-automation-docs')).toHaveAttribute(
      'href',
      `${docsUrl}/en/user-guide/apps/`,
    );

    await page.goto(app(repositoriesUrl(project.id)));
    await expect(page.getByTestId('kn-scm-rules-form')).toHaveCount(0);
    await expect(page.getByTestId('kn-scm-rules-app-off')).toContainText('Forge automation app');
    await page.getByTestId('kn-scm-rules-app-link').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/settings/apps$`));
    await expect(apps).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('kn-project-app-forge-automation-state')).toHaveText('Off');
  });

  test('a team member reads the apps without a switch', async ({ page, newUser }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    await openAs(page, member.api, settingsUrl(project.id));
    await expect(page.getByTestId('kn-project-apps-readonly')).toBeVisible();
    await expect(page.getByTestId('kn-project-app-forge-automation')).toBeVisible();
    await expect(page.locator('[data-testid$="-enable"], [data-testid$="-disable"]')).toHaveCount(
      0,
    );
    const refused = await member.api.send(
      'POST',
      `/api/v1/projects/${project.id}/apps/forge-automation/enable`,
    );
    expect(refused.status()).toBe(403);
  });

  test('the Product Owner enables the app, the rules appear, and disabling hides them again', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, settingsUrl(project.id));

    await expect(page.getByTestId('kn-project-app-forge-automation-state')).toHaveText('Off');
    await page.getByTestId('kn-project-app-forge-automation-enable').click();
    await expect(notification(page, 'Forge automation enabled.')).toBeVisible();
    await expect(page.getByTestId('kn-project-app-forge-automation-state')).toHaveText('On');
    await page.getByTestId('kn-project-code-tab').click();
    await expect(page.getByTestId('kn-scm-rules-form')).toBeVisible();
    await expect(page.getByTestId('kn-scm-rule-closeTasksOnMerge')).not.toBeChecked();
    await expect(page.getByTestId('kn-scm-rules-app-off')).toHaveCount(0);

    await page.getByTestId('kn-project-apps-tab').click();
    await page.getByTestId('kn-project-app-forge-automation-disable').click();
    await expect(
      notification(page, 'Forge automation disabled: its settings are kept.'),
    ).toBeVisible();
    await expect(page.getByTestId('kn-project-app-forge-automation-state')).toHaveText('Off');
    await page.getByTestId('kn-project-code-tab').click();
    await expect(page.getByTestId('kn-scm-rules-form')).toHaveCount(0);
    await expect(page.getByTestId('kn-scm-rules-app-off')).toBeVisible();
  });

  test('the server refuses to turn a rule on while the app is disabled, and lets rules be turned off', async ({
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const rules = await owner.api.send('PUT', `/api/v1/projects/${project.id}/scm/rules`, {
      closeTasksOnMerge: true,
    });
    expect(rules.status()).toBe(409);
    expect((await rules.json()).code).toBe('APP_DISABLED');
    const off = await owner.api.send('PUT', `/api/v1/projects/${project.id}/scm/rules`, {
      closeTasksOnMerge: false,
    });
    expect(off.status()).toBe(200);
  });
});
