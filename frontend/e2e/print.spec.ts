// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { app, expect, openAs, test, TestProject, uniq } from './fixtures';

const planningUrl = (project: TestProject) => `/projects/${project.id}/planning`;
const backlogUrl = (project: TestProject) => `/projects/${project.id}/backlog`;

/** Pages of a PDF made by Chromium, and the size of the first one in points. */
function pdfPages(pdf: Buffer): { count: number; width: number; height: number } {
  const text = pdf.toString('latin1');
  const box = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/.exec(text);
  return {
    count: text.match(/\/Type\s*\/Page[^s]/g)?.length ?? 0,
    width: Number(box?.[1]),
    height: Number(box?.[2]),
  };
}

async function cardBoxes(page: Page, testid: string) {
  const boxes = [];
  for (const card of await page.getByTestId(testid).all()) {
    boxes.push((await card.boundingBox())!);
  }
  return boxes;
}

test.describe('print cards', () => {
  test('printing a sprint gives one card per story and per task, two per row on A4 landscape', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const feature = await owner.api.createFeature(project.id, uniq('Accounts'));
    const release = await owner.api.createRelease(project.id);
    const [sprint] = await owner.api.generateSprints(project.id, release.id);
    const login = await owner.api.readyStory(project.id, {
      name: uniq('Sign in'),
      effort: 5,
      featureId: feature.id,
    });
    const logout = await owner.api.readyStory(project.id, {
      name: uniq('Sign out'),
      effort: 2,
      dependsOnId: login.id,
    });
    // Four stories: two rows, still one sheet.
    const extra = [
      await owner.api.readyStory(project.id, { name: uniq('Profile') }),
      await owner.api.readyStory(project.id, { name: uniq('Avatar') }),
    ];
    for (const story of [login, logout, ...extra]) {
      await owner.api.planStory(project.id, story.id, sprint.id);
    }
    const task = await owner.api.createStoryTask(project.id, login.id, { name: uniq('Form') });
    await owner.api.takeTask(project.id, task.id);
    // A test is set failed on a story in progress only.
    await owner.api.activateSprint(project.id, sprint.id);
    await owner.api.setTaskState(project.id, task.id, 'IN_PROGRESS');
    const tests = `/api/v1/projects/${project.id}/stories/${login.id}/acceptance-tests`;
    const failing = await owner.api.post<{ id: number }>(tests, {
      name: uniq('at'),
      description: '',
    });
    await owner.api.put(`${tests}/${failing.id}/state`, { state: 'FAILED' });
    await owner.api.post(tests, { name: uniq('at'), description: '' });
    const button = await owner.api.createStoryTask(project.id, logout.id, { name: uniq('Button') });
    const urgent = await owner.api.createSprintTask(project.id, sprint.id, 'URGENT', {
      name: uniq('Hotfix'),
    });

    await openAs(page, owner.api, planningUrl(project));
    await page.getByTestId(`kn-sprint-${sprint.id}-menu`).click();
    await page.getByTestId(`kn-sprint-${sprint.id}-menu-print`).click();
    await expect(page).toHaveURL(/\/planning\/sprints\/S1\/print$/);

    const stories = page.getByTestId('kn-print-story');
    await expect(stories).toHaveCount(4);
    await expect(stories.getByTestId('kn-print-story-name')).toHaveText([
      login.name,
      logout.name,
      ...extra.map((story) => story.name),
    ]);
    const first = stories.first();
    await expect(first.getByTestId('kn-print-story-key')).toHaveText(
      `${project.pkey}-${login.uid}`,
    );
    await expect(first.getByTestId('kn-print-story-effort')).toHaveText('5 pts');
    await expect(first.getByTestId('kn-print-story-state')).toHaveText('In progress');
    await expect(first).toContainText(feature.name);
    await expect(first.getByTestId('kn-print-story-tests')).toContainText('1 to check, 1 failed');
    await expect(stories.nth(1).getByTestId('kn-print-story-depends')).toContainText(
      `${project.pkey}-${login.uid} ${login.name}`,
    );

    const tasks = page.getByTestId('kn-print-task');
    await expect(tasks.getByTestId('kn-print-task-name')).toHaveText([
      urgent.name,
      task.name,
      button.name,
    ]);
    await expect(tasks.first()).toContainText('Urgent task');
    await expect(tasks.nth(1).getByTestId('kn-print-task-story')).toContainText(login.name);
    await expect(tasks.nth(1).getByTestId('kn-print-task-responsible')).toContainText(
      owner.user.firstName,
    );
    await expect(tasks.nth(2).getByTestId('kn-print-task-responsible')).toContainText('Unassigned');

    await page.getByTestId('kn-print-choice-stories').click();
    await expect(page).toHaveURL(/cards=stories/);
    await expect(tasks).toHaveCount(0);
    await page.getByTestId('kn-print-choice-all').click();
    await expect(tasks).toHaveCount(3);

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('kn-shell-header')).toBeHidden();
    await expect(page.getByTestId('kn-print-title')).toBeHidden();
    const [left, right, below] = await cardBoxes(page, 'kn-print-story');
    expect(Math.abs(left.y - right.y)).toBeLessThan(1);
    expect(right.x).toBeGreaterThan(left.x + left.width);
    expect(below.y).toBeGreaterThan(left.y + left.height);

    // Stories on the first sheet, the three tasks on the next two (two per row, two rows per sheet).
    // Four stories fill a whole sheet without spilling onto a second one.
    await page.emulateMedia({ media: 'screen' });
    await page.getByTestId('kn-print-choice-stories').click();
    await expect(tasks).toHaveCount(0);
    await page.emulateMedia({ media: 'print' });
    expect(pdfPages(await page.pdf({ preferCSSPageSize: true })).count).toBe(1);
    await page.emulateMedia({ media: 'screen' });
    await page.getByTestId('kn-print-choice-all').click();
    await expect(tasks).toHaveCount(3);
    await page.emulateMedia({ media: 'print' });
    const pdf = pdfPages(await page.pdf({ preferCSSPageSize: true }));
    expect(pdf.count).toBe(2);
    expect(Math.round(pdf.width)).toBe(842);
    expect(Math.round(pdf.height)).toBe(595);
  });

  test('a sprint without anything to print says so, and a stakeholder prints the backlog', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject({ privateProject: true });
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const release = await owner.api.createRelease(project.id);
    await owner.api.generateSprints(project.id, release.id);
    const story = await owner.api.readyStory(project.id, { name: uniq('Ready') });
    await owner.api.readyStory(project.id, { name: uniq('Other') });

    await openAs(page, stakeholder.api, `/projects/${project.id}/planning/sprints/S1/print`);
    await expect(page.getByTestId('kn-print-empty')).toContainText(
      'This sprint has no story and no task to print.',
    );
    await expect(page.getByTestId('kn-print-back')).toHaveAttribute('href', /\/planning$/);
    await expect(page.getByTestId('kn-print-button')).toBeDisabled();

    // In the dark theme the link is already white and underlined: its hover thickens the line,
    // and its focus ring sits on a line of its own, clear of the sentence.
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');
    const back = page.getByTestId('kn-print-back');
    await back.hover();
    await expect(back).toHaveCSS('text-decoration-thickness', '2px');
    await page.mouse.move(0, 0);
    await back.focus();
    await expect(back).toHaveCSS('outline-width', '2px');
    // In the link's own colour: the accent ring is under 3:1 on the dark warning ground.
    await expect
      .poll(() =>
        back.evaluate((el) => getComputedStyle(el).outlineColor === getComputedStyle(el).color),
      )
      .toBe(true);
    const ring = (await back.boundingBox())!;
    const sentence = (await page.getByTestId('kn-print-empty').locator('.notice').boundingBox())!;
    expect(ring.y - 4).toBeGreaterThanOrEqual(sentence.y + sentence.height);
    await page.emulateMedia({ colorScheme: 'light' });

    await page.goto(app(backlogUrl(project)));
    await page.getByTestId('kn-project-backlog-view-backlog').click();
    // The page prints what the backlog shows: the view and the filters.
    await page.getByTestId('kn-project-backlog-search-input').fill(story.name);
    await page.getByTestId('kn-page-menu-button').click();
    await page.getByTestId('kn-project-backlog-print').click();
    await expect(page).toHaveURL(/\/backlog\/print\?view=backlog&q=/);
    await expect(page.getByTestId('kn-print-filtered')).toHaveText(
      `Filters: Search: ${story.name}`,
    );
    await expect(page.getByTestId('kn-print-title')).toContainText(
      'Cards of the backlog (Backlog)',
    );
    await expect(page.getByTestId('kn-print-story-name')).toHaveText([story.name]);
    await expect(page.getByTestId('kn-print-button')).toBeEnabled();
  });
});
