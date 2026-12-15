// SPDX-License-Identifier: AGPL-3.0-only
import { Api, addDays, app, dialog, expect, openAs, test, today } from './fixtures';

async function runningSprint(api: Api, options: { activate?: boolean } = {}) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id);
  const sprint = await api.createSprint(project.id, release.id, {
    startDate: today(),
    endDate: addDays(13),
  });
  const story = await api.readyStory(project.id, { effort: 3 });
  await api.planStory(project.id, story.id, sprint.id);
  await api.createStoryTask(project.id, story.id, { estimation: 4 });
  await api.createStoryTask(project.id, story.id, { estimation: 6 });
  if (options.activate ?? true) {
    await api.activateSprint(project.id, sprint.id);
  }
  return { project, release, sprint, story };
}

test.describe('reports', () => {
  test('board charts show the burndown with its ideal line and the burnups', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project } = await runningSprint(owner.api);
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    await page.getByTestId('kn-report-board-button').click();
    await expect(dialog(page)).toContainText('Charts');
    await expect(page.getByTestId('kn-report-sprint-name')).toContainText('Sprint 1 – ');
    await expect(page.getByTestId('kn-report-sprint-baseline')).toHaveText('Baseline 10 h');
    await expect(page.getByTestId('kn-report-sprint-remaining-series-remaining')).toHaveAttribute(
      'data-points',
      '1',
    );
    await expect(page.getByTestId('kn-report-sprint-remaining-series-ideal')).toHaveAttribute(
      'data-points',
      '14',
    );
    const ideal = page.getByTestId('kn-report-sprint-remaining-legend-ideal');
    await expect(ideal).toHaveAttribute('aria-pressed', 'true');
    await ideal.click();
    await expect(ideal).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('kn-report-sprint-remaining-series-ideal')).toHaveCount(0);
    await ideal.click();
    await expect(page.getByTestId('kn-report-sprint-remaining-chart')).toHaveAttribute(
      'role',
      'img',
    );

    await page.getByTestId('kn-report-sprint-remaining-toggle').click();
    await expect(page.getByTestId('kn-report-sprint-remaining-table')).toBeVisible();
    await expect(page.getByTestId('kn-report-sprint-remaining-cell-0-remaining')).toHaveText(
      '10 h',
    );
    await expect(page.getByTestId('kn-report-sprint-remaining-cell-1-remaining')).toHaveText('—');

    await page.getByTestId('kn-report-sprint-tab-tasks').click();
    await expect(page.getByTestId('kn-report-sprint-baseline')).toHaveCount(0);
    await expect(page.getByTestId('kn-report-sprint-tasks-legend-total')).toContainText('Total');
    await expect(page.getByTestId('kn-report-sprint-tasks-cell-0-total')).toHaveText('2');
    await expect(page.getByTestId('kn-report-sprint-tasks-cell-0-done')).toHaveText('0');

    await page.getByTestId('kn-report-sprint-tab-points').click();
    await expect(page.getByTestId('kn-report-sprint-points-cell-0-total')).toHaveText('3');

    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
  });

  test('a waiting sprint explains that charts start with the sprint', async ({ page, newUser }) => {
    const owner = await newUser();
    const { project } = await runningSprint(owner.api, { activate: false });
    await openAs(page, owner.api, `/projects/${project.id}/board`);

    await page.getByTestId('kn-report-board-button').click();
    await expect(page.getByTestId('kn-report-sprint-not-started')).toHaveText(
      'Charts start when the sprint starts.',
    );
    await expect(page.getByTestId('kn-report-sprint-tabs')).toHaveCount(0);
  });

  test('planning charts show the release burnup, the velocity and the sprint burndown', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, release, sprint } = await runningSprint(owner.api);
    await openAs(page, owner.api, `/projects/${project.id}/planning`);

    await page.getByTestId('kn-report-release-button').click();
    await expect(dialog(page)).toContainText('Charts');
    await expect(page.getByTestId('kn-report-release-name')).toHaveText(release.name);
    await expect(page.getByTestId('kn-report-release-burnup-series-scope')).toHaveAttribute(
      'data-points',
      '1',
    );
    await page.getByTestId('kn-report-release-burnup-toggle').click();
    await expect(page.getByTestId('kn-report-release-burnup-row-0')).toContainText(
      'Sprint 1 (in progress)',
    );
    await expect(page.getByTestId('kn-report-release-burnup-cell-0-scope')).toHaveText('3');
    await expect(page.getByTestId('kn-report-release-burnup-cell-0-done')).toHaveText('0');

    await page.getByTestId('kn-report-release-tab-velocity').click();
    await expect(page.getByTestId('kn-report-release-velocity-bars')).toBeVisible();
    await expect(page.getByTestId('kn-report-release-velocity-cell-0-capacity')).toHaveText('3');
    await expect(page.getByTestId('kn-report-release-velocity-cell-0-velocity')).toHaveText('—');
    await expect(page.getByTestId('kn-report-release-velocity-cell-0-current')).toHaveText('0');
    await expect(page.getByTestId('kn-report-release-velocity-legend-current')).toContainText(
      'Velocity (in progress)',
    );

    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();

    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    await page.getByTestId(`kn-report-sprint-${sprint.id}-burndown`).click();
    await expect(dialog(page)).toContainText('Charts');
    await expect(page.getByTestId('kn-report-sprint-name')).toContainText('Sprint 1 – ');
    await expect(page.getByTestId('kn-report-sprint-remaining-series-remaining')).toBeVisible();
  });

  test('the parking lot and the project velocity follow the done stories and the closed sprints', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id);
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const feature = await owner.api.createFeature(project.id, 'Checkout flow');
    const story = await owner.api.readyStory(project.id, { effort: 3, featureId: feature.id });
    const second = await owner.api.readyStory(project.id, { effort: 2, featureId: feature.id });
    await owner.api.planStory(project.id, story.id, sprint.id);
    await owner.api.planStory(project.id, second.id, sprint.id);
    await owner.api.activateSprint(project.id, sprint.id);
    await owner.api.doneStory(project.id, story.id);

    await openAs(page, owner.api, `/projects/${project.id}/planning`);
    await page.getByTestId('kn-report-release-button').click();
    await page.getByTestId('kn-report-release-tab-parkingLot').click();
    await expect(page.getByTestId('kn-report-release-parking-lot-feature-0')).toContainText(
      'Checkout flow',
    );
    await expect(page.getByTestId('kn-report-release-parking-lot-percent-0')).toHaveText('50%');
    await page.keyboard.press('Escape');

    await page.getByTestId('kn-project-reports-tab').click();
    await expect(page.getByTestId('kn-scrum-reports-no-closed-sprints')).toBeVisible();

    await owner.api.doneStory(project.id, second.id);
    await owner.api.closeSprint(project.id, sprint.id);
    await page.reload();
    await expect(page.getByTestId('kn-scrum-reports-velocity-bars')).toBeVisible();
    await page.getByTestId('kn-scrum-reports-velocity-toggle').click();
    await expect(page.getByTestId('kn-scrum-reports-velocity-row-0')).toContainText('Sprint 1');
    await expect(page.getByTestId('kn-scrum-reports-velocity-cell-0-capacity')).toHaveText('5');
    await expect(page.getByTestId('kn-scrum-reports-velocity-cell-0-velocity')).toHaveText('5');

    await page.getByTestId('kn-scrum-reports-tab-parkingLot').click();
    await expect(page.getByTestId('kn-scrum-reports-parking-lot-percent-0')).toHaveText('100%');
  });

  test('the cumulative flow starts with the sprint, then gains a point at each close', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const release = await owner.api.createRelease(project.id);
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    const story = await owner.api.readyStory(project.id, { effort: 3 });
    const second = await owner.api.readyStory(project.id, { effort: 2 });
    await owner.api.planStory(project.id, story.id, sprint.id);
    await owner.api.planStory(project.id, second.id, sprint.id);

    await openAs(page, stakeholder.api, `/projects/${project.id}/reports`);
    await page.getByTestId('kn-scrum-reports-tab-cumulativeFlow').click();
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-empty')).toBeVisible();

    await owner.api.activateSprint(project.id, sprint.id);
    await owner.api.doneStory(project.id, story.id);
    await page.reload();
    await page.getByTestId('kn-scrum-reports-tab-cumulativeFlow').click();
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-bars')).toBeVisible();
    await page.getByTestId('kn-scrum-reports-cumulative-flow-toggle').click();
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-row-0')).toContainText('Start');
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-cell-0-inProgress')).toHaveText(
      '2',
    );
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-row-1')).toContainText(
      'Sprint 1 (in progress)',
    );
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-cell-1-done')).toHaveText('1');

    await owner.api.doneStory(project.id, second.id);
    await owner.api.closeSprint(project.id, sprint.id);
    await page.reload();
    await page.getByTestId('kn-scrum-reports-tab-cumulativeFlow').click();
    await page.getByTestId('kn-scrum-reports-cumulative-flow-toggle').click();
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-row-1')).toHaveText(
      /^\s*Sprint 1\s/,
    );
    await expect(page.getByTestId('kn-scrum-reports-cumulative-flow-cell-1-done')).toHaveText('2');

    await openAs(page, stakeholder.api, `/projects/${project.id}/planning`);
    await page.getByTestId('kn-report-release-button').click();
    await page.getByTestId('kn-report-release-tab-cumulativeFlow').click();
    await expect(page.getByTestId('kn-report-release-cumulative-flow-bars')).toBeVisible();
  });

  test('the release charts keep one height across tabs, name the chosen tab and hint inside the plot', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const { project, release, sprint, story } = await runningSprint(owner.api);
    await owner.api.createSprint(project.id, release.id, {
      startDate: addDays(14),
      endDate: addDays(27),
    });
    const feature = await owner.api.createFeature(project.id, 'Checkout flow');
    await owner.api.readyStory(project.id, { effort: 2, featureId: feature.id });
    await owner.api.doneStory(project.id, story.id);
    await openAs(page, owner.api, `/projects/${project.id}/planning`);
    await page.getByTestId('kn-report-release-button').click();
    await expect(page.getByTestId('kn-report-release-name')).toHaveText(release.name);

    const heights = new Set<number>();
    const chartHeights = new Set<number>();
    // A taller window gives the panel more room: the cumulative flow's scope line must not come
    // out of its chart there either.
    await page.setViewportSize({ width: 1280, height: 1000 });
    for (const tab of ['burnup', 'velocity', 'cumulativeFlow', 'parkingLot']) {
      await page.getByTestId(`kn-report-release-tab-${tab}`).click();
      await expect(page.getByTestId(`kn-report-release-tab-${tab}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      const box = await page.getByTestId('kn-report-release-panel').boundingBox();
      heights.add(Math.round(box?.height ?? 0));
      if (tab !== 'parkingLot') {
        const testid = tab === 'cumulativeFlow' ? 'cumulative-flow' : tab;
        const chart = await page
          .getByTestId(`kn-report-release-${testid}-chart`)
          .locator('tui-axes')
          .boundingBox();
        chartHeights.add(Math.round(chart?.height ?? 0));
      }
    }
    expect([...heights]).toHaveLength(1);
    expect([...chartHeights]).toHaveLength(1);
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.getByTestId('kn-report-release-tab-burnup')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // The cumulative flow legend stays on one line, top of the pile first like its hint.
    await page.getByTestId('kn-report-release-tab-cumulativeFlow').click();
    const legend = page.getByTestId('kn-report-release-cumulative-flow-legend');
    const legendItems = legend.locator('button');
    await expect(legendItems.first()).toHaveAttribute(
      'data-testid',
      'kn-report-release-cumulative-flow-legend-suggested',
    );
    await expect(legendItems.last()).toHaveAttribute(
      'data-testid',
      'kn-report-release-cumulative-flow-legend-done',
    );
    const firstItem = await legendItems.first().boundingBox();
    expect(Math.round((await legend.boundingBox())!.height)).toBe(Math.round(firstItem!.height));

    await page.getByTestId('kn-report-release-tab-velocity').click();
    const bars = page.getByTestId('kn-report-release-velocity-bars');
    const plot = (await bars.boundingBox())!;
    // Taiga draws a bar set in the middle half of its sprint.
    const barsRight = plot.x + (plot.width / 2) * 0.75;
    await page.mouse.move(plot.x + plot.width / 4, plot.y + plot.height - 4);
    const hint = page.getByTestId('kn-report-release-velocity-hint');
    await expect(hint).toContainText('Sprint 1');
    const box = (await hint.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(plot.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(plot.y + plot.height + 1);
    // Beside the hovered bars, not over them.
    expect(box.x).toBeGreaterThanOrEqual(barsRight - 1);
    for (const testid of [
      'kn-report-release-velocity-legend',
      'kn-report-release-velocity-toggle',
      'kn-report-release-tabs',
    ]) {
      const other = (await page.getByTestId(testid).boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(other.y + other.height);
    }

    // The hint lets the pointer through to the next sprint, under it.
    await page.mouse.move(plot.x + (plot.width * 3) / 4, plot.y + plot.height / 2);
    await expect(hint).toContainText('Sprint 2');

    // A day or sprint of a line chart shows its hint on keyboard focus too.
    await page.getByTestId('kn-report-release-tab-burnup').click();
    await page.getByTestId('kn-report-release-burnup-column-1').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('kn-report-release-burnup-hint')).toContainText('Sprint 1');

    await page.keyboard.press('Escape');
    await owner.api.closeSprint(project.id, sprint.id);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(app(`/projects/${project.id}/reports`));
    const pageHeights = new Set<number>();
    for (const [tab, testid] of [
      ['velocity', 'velocity'],
      ['cumulativeFlow', 'cumulative-flow'],
    ]) {
      await page.getByTestId(`kn-scrum-reports-tab-${tab}`).click();
      const plotBox = await page
        .getByTestId(`kn-scrum-reports-${testid}-chart`)
        .locator('tui-axes')
        .boundingBox();
      pageHeights.add(Math.round(plotBox?.height ?? 0));
    }
    expect([...pageHeights]).toHaveLength(1);
  });

  test('on a phone the report tabs fade at the edge they scroll to', async ({ page, newUser }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const owner = await newUser();
    const project = await owner.api.createProject();
    await openAs(page, owner.api, `/projects/${project.id}/reports`);
    const tabs = page.locator('kn-report-tabs');
    await expect(page.getByTestId('kn-scrum-reports-tab-velocity')).toBeVisible();
    await expect(tabs).toHaveClass(/_end/);
    await expect(tabs).not.toHaveClass(/_start/);
    await tabs.evaluate((element) => element.scrollTo({ left: element.scrollWidth }));
    await expect(tabs).toHaveClass(/_start/);
    await expect(tabs).not.toHaveClass(/_end/);
  });
});
