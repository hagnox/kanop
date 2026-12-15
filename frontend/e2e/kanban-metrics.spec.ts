// SPDX-License-Identifier: AGPL-3.0-only
import { expect, openAs, test, app } from './fixtures';

test.describe('Kanban metrics', () => {
  test('a Kanban project shows its throughput and cycle time from the Reports tab, a direct link and a reload', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    const [worked, direct, open] = [
      await api.createStory(project.id),
      await api.createStory(project.id),
      await api.createStory(project.id),
    ];
    for (const story of [worked, direct, open]) {
      await api.acceptStory(project.id, story.id);
    }
    await api.moveKanbanStory(project.id, worked.id, 'IN_PROGRESS');
    await api.moveKanbanStory(project.id, worked.id, 'DONE');
    await api.moveKanbanStory(project.id, direct.id, 'DONE');
    await api.moveKanbanStory(project.id, open.id, 'IN_PROGRESS');

    await openAs(page, api, `/projects/${project.id}/kanban`);
    await page.getByTestId('kn-project-reports-tab').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project.pkey}/reports$`));
    await expect(page.getByTestId('kn-project-reports-tab')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('kn-kanban-metrics-throughput')).toHaveText('2 stories');
    await expect(page.getByTestId('kn-kanban-metrics-throughput-bars')).toBeVisible();
    const rows = page.getByTestId('kn-kanban-metrics-stories').locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId(`kn-kanban-metrics-story-${worked.uid}`)).toContainText(
      `${project.pkey}-${worked.uid}`,
    );
    await expect(page.getByTestId(`kn-kanban-metrics-story-cycle-${direct.uid}`)).toContainText(
      'Never in progress',
    );
    await expect(page.getByTestId(`kn-kanban-metrics-story-${open.uid}`)).toHaveCount(0);

    await page.getByTestId('kn-kanban-metrics-tab-cycleTime').click();
    await expect(page.getByTestId('kn-kanban-metrics-cycleTime-series-median')).toBeVisible();
    await expect(page.getByTestId('kn-kanban-metrics-cycleTime-series-p85')).toBeVisible();

    await page.getByTestId('kn-kanban-metrics-range-input').click();
    await page.getByRole('menuitemradio', { name: 'Last 4 weeks' }).click();
    await expect(page).toHaveURL(/\/reports\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/);
    const ranged = page.url();
    await expect(page.getByTestId('kn-kanban-metrics-throughput')).toHaveText('2 stories');
    await page.reload();
    await expect(page).toHaveURL(ranged);
    await expect(page.getByTestId('kn-kanban-metrics-throughput')).toHaveText('2 stories');

    await page.goto(app(`/projects/${project.id}/reports?from=2020-01-06&to=2020-01-12`));
    await expect(page.getByTestId('kn-kanban-metrics-empty')).toContainText(
      'No story was finished in this period.',
    );
    await expect(page.getByTestId('kn-kanban-metrics-range-input')).toHaveValue(/2020/);

    await page.goto(app(`/projects/${project.id}/reports`));
    await page.getByTestId(`kn-kanban-metrics-story-link-${worked.uid}`).click();
    await expect(page).toHaveURL(
      new RegExp(`/projects/${project.pkey}/backlog\\?story=${worked.id}`),
    );
  });

  test('at 1280 px the period calendar and its presets fit their dropdown without scrolling', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject({ type: 'KANBAN' });
    await page.setViewportSize({ width: 1280, height: 800 });
    // December 2026 starts on a Tuesday and spans six weeks: the tallest month.
    await openAs(page, api, `/projects/${project.id}/reports?from=2026-11-30&to=2026-12-06`);
    await page.getByTestId('kn-kanban-metrics-range-input').click();
    const calendar = page.locator('tui-calendar-range.kn-range-calendar');
    await expect(calendar).toBeVisible();
    const sizes = await calendar.evaluate((el) => {
      const dropdown = el.closest('tui-dropdown')!;
      return [dropdown.scrollHeight - dropdown.clientHeight, el.scrollHeight - el.clientHeight];
    });
    expect(sizes).toEqual([0, 0]);
  });

  test('a Scrum project offers its own reports, not the Kanban metrics', async ({
    page,
    newUser,
  }) => {
    const { api } = await newUser();
    const project = await api.createProject();
    expect((await api.send('GET', `/api/v1/projects/${project.id}/kanban/metrics`)).status()).toBe(
      409,
    );
    await openAs(page, api, `/projects/${project.id}/reports`);
    await expect(page.getByTestId('kn-scrum-reports-tabs')).toBeVisible();
    await expect(page.getByTestId('kn-kanban-metrics-range-input')).toHaveCount(0);
  });
});
