// SPDX-License-Identifier: AGPL-3.0-only
import { Page, Route } from '@playwright/test';
import { expect, openAs, test } from './fixtures';

// The assistant settings are one row for the instance (admin-assistant.spec.ts changes them), so the
// assistant API is answered here in the browser: the model provider is simulated by canned turns. The
// conversation service itself is covered by the backend scenarios (assistant-conversation-api.feature).
const ON = { enabled: true, projectAllowed: true, capReached: false, resetsAt: null };

interface Turns {
  status?: Record<string, unknown>;
  start?: string;
  messages?: string;
  confirm?: string;
}

function sse(...events: [string, Record<string, unknown>][]): string {
  return events.map(([name, data]) => `event:${name}\ndata:${JSON.stringify(data)}\n\n`).join('');
}

async function simulate(page: Page, turns: Turns): Promise<void> {
  const answer = (route: Route, body: string) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body });
  await page.route('**/api/v1/assistant/status*', (route) =>
    route.fulfill({ json: turns.status ?? ON }),
  );
  await page.route('**/api/v1/assistant/conversations', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [] })
      : answer(route, turns.start ?? ''),
  );
  await page.route('**/api/v1/assistant/conversations/*/messages', (route) =>
    answer(route, turns.messages ?? ''),
  );
  await page.route('**/api/v1/assistant/conversations/*/confirmations/*/confirm', (route) =>
    answer(route, turns.confirm ?? ''),
  );
}

test.describe('Assistant panel', () => {
  test('opens from its button or ], as the outermost column, and closes with Escape', async ({
    page,
    adminApi,
  }) => {
    const project = await adminApi.createProject();
    await simulate(page, {});
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAs(page, adminApi, `/projects/${project.id}/backlog`);

    const button = page.getByTestId('kn-shell-assistant-button');
    await expect(button).toHaveAttribute('aria-keyshortcuts', ']');
    await page.locator('body').press(']');
    const panel = page.getByTestId('kn-assistant-panel');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('kn-assistant-panel-rights')).toContainText(
      'Acts with your rights',
    );
    await expect(page.getByTestId('kn-assistant-panel-project-chip')).toContainText(project.name);
    await expect(page.getByTestId('kn-assistant-panel-input')).toBeFocused();
    const box = (await panel.boundingBox())!;
    expect(Math.round(box.x + box.width)).toBe(1280);
    const main = (await page.locator('#kn-main').boundingBox())!;
    expect(main.x + main.width).toBeLessThanOrEqual(box.x + 1);

    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
    await button.click();
    await expect(panel).toBeVisible();
    await page.getByTestId('kn-assistant-panel-close-button').click();
    await expect(panel).toHaveCount(0);
  });

  test('below 768 px it covers the page, keeps the focus and gives it back', async ({
    page,
    adminApi,
  }) => {
    const project = await adminApi.createProject();
    await simulate(page, {});
    await page.setViewportSize({ width: 700, height: 800 });
    await openAs(page, adminApi, `/projects/${project.id}/backlog`);
    const button = page.getByTestId('kn-shell-assistant-button');
    await button.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(page.getByTestId('kn-assistant-panel-input')).toBeFocused();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
    }
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('kn-assistant-panel')).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test('a change waits for the confirmation, then links to the item, whose details open beside the panel', async ({
    page,
    adminApi,
  }) => {
    const project = await adminApi.createProject();
    const story = await adminApi.createStory(project.id, { name: 'Login form' });
    await simulate(page, {
      start: sse(
        ['conversation', { id: 41, title: 'Rename it' }],
        [
          'running',
          { toolName: 'get_story', arguments: { projectId: project.id, storyId: story.id } },
        ],
        [
          'tool',
          { id: 42, toolName: 'get_story', error: false, confirmation: null, content: '{}' },
        ],
        [
          'confirmation',
          {
            id: 43,
            toolName: 'update_story',
            arguments: { projectId: project.id, storyId: story.id, name: 'Sign-in form' },
            before: JSON.stringify({ id: story.id, name: 'Login form' }),
          },
        ],
        ['done', { conversationId: 41, waiting: true }],
      ),
      confirm: sse(
        [
          'tool',
          {
            id: 43,
            toolName: 'update_story',
            error: false,
            confirmation: 'CONFIRMED',
            content: '{}',
          },
        ],
        ['message', { id: 44, content: 'The story is renamed.' }],
        ['done', { conversationId: 41, waiting: false }],
      ),
    });
    await page.setViewportSize({ width: 1920, height: 1000 });
    await openAs(page, adminApi, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-shell-assistant-button').click();

    await page.getByTestId('kn-assistant-panel-input').fill('Rename Login form to Sign-in form');
    await page.getByTestId('kn-assistant-panel-input').press('Enter');
    const card = page.getByTestId('kn-assistant-confirmation');
    await expect(card).toContainText('Change the story');
    await expect(page.getByTestId('kn-assistant-confirmation-row-name')).toContainText(
      'Login form',
    );
    await expect(page.getByTestId('kn-assistant-confirmation-row-name')).toContainText(
      'Sign-in form',
    );
    await page.getByTestId('kn-assistant-confirmation-confirm-button').click();
    await expect(page.getByTestId('kn-assistant-entry-tool-done')).toContainText(
      'Done: Change the story',
    );
    await expect(page.getByTestId('kn-assistant-entry-assistant')).toHaveText(
      'The story is renamed.',
    );

    const itemLink = page
      .getByTestId('kn-assistant-entry-tool-done')
      .getByTestId('kn-assistant-entry-link');
    const storyPath = new RegExp(`/projects/${project.pkey}/backlog\\?story=${story.id}$`);
    await expect(itemLink).toHaveAttribute('href', storyPath);
    await itemLink.click();
    await expect(page).toHaveURL(storyPath);
    const drawer = page.getByTestId('kn-details-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('kn-assistant-panel')).toBeVisible();
    // The drawer opens at the left of the panel, which stays the outermost column.
    await expect
      .poll(async () => {
        const left = (await page.getByTestId('kn-assistant-panel').boundingBox())!.x;
        const drawerBox = (await drawer.boundingBox())!;
        return Math.round(drawerBox.x + drawerBox.width - left);
      })
      .toBeLessThanOrEqual(0);
  });

  test('shows a provider failure with Retry and keeps the text, and says when the cap is reached', async ({
    page,
    adminApi,
  }) => {
    const project = await adminApi.createProject();
    await simulate(page, {
      start: sse(
        ['conversation', { id: 51, title: 'Hello' }],
        ['error', { code: 'ASSISTANT_PROVIDER_FAILED', message: 'down', outcome: 'UNREACHABLE' }],
      ),
    });
    await openAs(page, adminApi, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-shell-assistant-button').click();
    await page.getByTestId('kn-assistant-panel-input').fill('Hello');
    await page.getByTestId('kn-assistant-panel-send-button').click();
    await expect(page.getByTestId('kn-assistant-panel-error')).toContainText(
      'The model provider did not answer',
    );
    await expect(page.getByTestId('kn-assistant-panel-input')).toHaveValue('Hello');
    await expect(page.getByTestId('kn-assistant-panel-retry-button')).toBeVisible();

    await page.unroute('**/api/v1/assistant/status*');
    await page.route('**/api/v1/assistant/status*', (route) =>
      route.fulfill({ json: { ...ON, capReached: true, resetsAt: '2030-01-01T00:00:00Z' } }),
    );
    await page.reload();
    await page.getByTestId('kn-shell-assistant-button').click();
    await expect(page.getByTestId('kn-assistant-panel-cap')).toContainText('usage limit');
    await expect(page.getByTestId('kn-assistant-panel-send-button')).toBeDisabled();
  });

  test('a project outside the allowed ones is said, and the user can go on without it', async ({
    page,
    adminApi,
  }) => {
    const project = await adminApi.createProject();
    await simulate(page, { status: { ...ON, projectAllowed: false } });
    await openAs(page, adminApi, `/projects/${project.id}/backlog`);
    await page.getByTestId('kn-shell-assistant-button').click();
    await expect(page.getByTestId('kn-assistant-panel-not-allowed')).toBeVisible();
    await page.getByTestId('kn-assistant-panel-leave-out-project').click();
    await expect(page.getByTestId('kn-assistant-panel-project-chip')).toHaveCount(0);
    await expect(page.getByTestId('kn-assistant-panel-not-allowed')).toHaveCount(0);
    await expect(page.getByTestId('kn-assistant-panel-intro')).toContainText('Outside a project');
  });

  test('offers no button while the assistant is off', async ({ page, adminApi }) => {
    await simulate(page, {
      status: { enabled: false, projectAllowed: null, capReached: false, resetsAt: null },
    });
    await openAs(page, adminApi, '/projects');
    await expect(page.getByTestId('kn-shell-header')).toBeVisible();
    await expect(page.getByTestId('kn-shell-assistant-button')).toHaveCount(0);
    await page.locator('body').press(']');
    await expect(page.getByTestId('kn-assistant-panel')).toHaveCount(0);
  });
});
