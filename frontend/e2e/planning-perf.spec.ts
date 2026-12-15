// SPDX-License-Identifier: AGPL-3.0-only
import { Api, Page, addDays, expect, openAs, test } from './fixtures';

const SPRINTS = 25;
const STORIES_PER_SPRINT = 20;

/** Runs `tasks` with at most `limit` of them in flight. */
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await tasks[index]();
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

async function largeRelease(api: Api) {
  const project = await api.createProject();
  const release = await api.createRelease(project.id, { endDate: addDays(SPRINTS * 14 - 1) });
  const sprints = await api.generateSprints(project.id, release.id);
  expect(sprints).toHaveLength(SPRINTS);
  await pool(
    Array.from(
      { length: SPRINTS * STORIES_PER_SPRINT },
      () => () => api.readyStory(project.id, { effort: 1 }),
    ),
    6,
  );
  for (const sprint of sprints) {
    await api.post(`/api/v1/projects/${project.id}/sprints/${sprint.id}/auto-plan`, {
      plannedVelocity: STORIES_PER_SPRINT,
    });
  }
  return { project, sprints };
}

interface Probe {
  /** Durations of the long animation frames (over 50 ms). */
  longFrames: number[];
  /** Frame intervals while the drag runs. */
  frames: number[];
  moveAt: number;
  dragAt: number;
  paintedAt: number;
}

/**
 * Records in the page the long animation frames, the time from the move that starts the drag to
 * the next painted frame, and the frame intervals of the drag.
 */
async function installProbe(page: Page) {
  await page.addInitScript(() => {
    const probe: Probe = { longFrames: [], frames: [], moveAt: 0, dragAt: 0, paintedAt: 0 };
    (window as unknown as { probe: Probe }).probe = probe;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        probe.longFrames.push(entry.duration);
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
    window.addEventListener(
      'mousemove',
      () => {
        if (!probe.dragAt) {
          probe.moveAt = performance.now();
        }
      },
      true,
    );
    // The init script runs before the document has its root element.
    const watchDrag = () => {
      const root = document.documentElement;
      new MutationObserver(() => {
        if (probe.dragAt || !root.classList.contains('kn-dragging')) {
          return;
        }
        probe.dragAt = performance.now();
        requestAnimationFrame(() =>
          setTimeout(() => {
            probe.paintedAt = performance.now();
            let last = probe.paintedAt;
            const frame = (now: number) => {
              probe.frames.push(now - last);
              last = now;
              if (root.classList.contains('kn-dragging')) {
                requestAnimationFrame(frame);
              }
            };
            requestAnimationFrame(frame);
          }),
        );
      }).observe(root, { attributes: true, attributeFilter: ['class'] });
    };
    document.addEventListener('DOMContentLoaded', watchDrag);
  });
}

const probe = (page: Page) => page.evaluate(() => (window as unknown as { probe: Probe }).probe);

function stats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
  return {
    count: values.length,
    mean: Math.round(mean),
    p95: Math.round(at(0.95)),
    max: Math.round(at(1)),
  };
}

test(
  'a release of 25 sprints of 20 stories renders the page only and drags across it',
  { tag: '@perf' },
  async ({ page, newUser }) => {
    test.setTimeout(300_000);
    const owner = await newUser();
    const { project, sprints } = await largeRelease(owner.api);
    const [first, second] = sprints;
    const target = sprints[8];
    await installProbe(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    const opened = Date.now();
    await openAs(page, owner.api, `/projects/${project.id}/planning`);
    const firstList = page.getByTestId(`kn-sprint-${first.id}-stories-list`);
    const handles = page.locator('[data-testid^="kn-plan-story-"][data-testid$="-handle"]');
    await expect(firstList.locator('[data-testid$="-handle"]')).toHaveCount(STORIES_PER_SPRINT);
    const loadMs = Date.now() - opened;

    // Two columns fit at 1280px: the page and its neighbour columns carry cards, the other
    // columns keep their drop list with stand-ins.
    expect(await handles.count()).toBeLessThanOrEqual(4 * STORIES_PER_SPRINT);
    expect(await page.locator('[data-testid$="-stories-list"]').count()).toBe(SPRINTS);
    const elements = await page.evaluate(() => document.querySelectorAll('*').length);
    expect(elements).toBeLessThan(4000);
    const loadFrames = stats((await probe(page)).longFrames);

    const handle = firstList.locator('[data-testid$="-handle"]').first();
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 20, { steps: 5 });
    await expect(page.locator('.cdk-drag-preview')).toHaveCount(1);
    await expect.poll(async () => (await probe(page)).paintedAt).toBeGreaterThan(0);
    const started = await probe(page);
    const dragStartMs = Math.round(started.paintedAt - started.moveAt);
    const longBeforeScroll = started.longFrames.length;

    const board = (await page.getByTestId('kn-project-planning-board').boundingBox())!;
    const lane = (await page.getByTestId(`kn-sprint-${second.id}-stories-list`).boundingBox())!;
    await page.mouse.move(lane.x + 40, lane.y + 40, { steps: 10 });
    const scrolling = Date.now();
    await page.mouse.move(board.x + board.width - 4, lane.y + 40, { steps: 10 });
    const column = page.getByTestId(`kn-sprint-${target.id}`);
    await expect
      .poll(
        async () => {
          const rect = await column.boundingBox();
          return !!rect && rect.x + rect.width <= board.x + board.width + 1;
        },
        { timeout: 60_000, intervals: [100] },
      )
      .toBe(true);
    const scrollMs = Date.now() - scrolling;
    const targetList = page.getByTestId(`kn-sprint-${target.id}-stories-list`);
    const drop = (await targetList.boundingBox())!;
    await page.mouse.move(drop.x + drop.width / 2, lane.y + 60, { steps: 10 });
    const scrolled = await probe(page);
    await page.mouse.up();
    await expect
      .poll(async () => (await owner.api.listSprintStories(project.id, target.id)).length)
      .toBe(STORIES_PER_SPRINT + 1);

    const scrollLongFrames = scrolled.longFrames.slice(longBeforeScroll);
    const report = {
      elements,
      loadMs,
      loadLongFrames: loadFrames,
      dragStartMs,
      scrollMs,
      scrollFrames: stats(scrolled.frames),
      scrollLongFrames: stats(scrollLongFrames),
      scrollFramesOver400: scrollLongFrames.filter((ms) => ms >= 400).length,
    };
    test.info().annotations.push({ type: 'perf', description: JSON.stringify(report) });
    console.log(`planning perf ${JSON.stringify(report)}`);
    // Loose budgets: with every card of the release rendered, a drag took over a second to start
    // and scrolled with 0.7 s frames (2026-11-14); deferred columns bring them to ~0.2 s and ~0.1 s
    // on the dev machine.
    expect(dragStartMs).toBeLessThan(800);
    // One frame can stall on a busy machine (other builds, the second
    // worker): a single one may pass 0.4 s, as long as it stays under 1 s.
    expect(report.scrollFramesOver400).toBeLessThanOrEqual(1);
    expect(report.scrollLongFrames.max).toBeLessThan(1000);
  },
);
