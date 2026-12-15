// SPDX-License-Identifier: AGPL-3.0-only
import { DisplayMode } from '../layout/display-mode';

/**
 * Legacy shows 3 sprint columns on wide windows, 2 on medium ones, 1 otherwise. Kanop goes up to 6:
 * an ultrawide screen shows more sprints instead of wider columns.
 */
export const MAX_VISIBLE_SPRINTS = 6;
/** Shown before the sprint area is measured, as legacy does on a wide window. */
export const DEFAULT_VISIBLE_SPRINTS = 3;

/**
 * Note width per display mode, as `.kn-note` and `.kn-note-grid-grid` set it in styles.scss. A list
 * row takes the list width: the small note width is the narrowest that still reads well.
 */
const NOTE_WIDTH_REM: Record<DisplayMode, number> = { small: 11.375, grid: 12.8125, list: 11.375 };
const NOTE_GAP_REM = 0.5;
/** Gap between the backlog and the sprint columns, and between sprint columns. */
export const SPRINT_COLUMN_GAP_REM = 1;
const COLUMN_GAP_REM = SPRINT_COLUMN_GAP_REM;
/**
 * A measured width is a whole number of px next to columns of fractional px: it can come out up
 * to 1 px short of an exact fit, which would drop a column or a note per column.
 */
const MEASURE_SLACK_PX = 1;
/** Sprint column padding (2 x 0.4375rem) and its 1px border. */
const SPRINT_FRAME_REM = 0.875 + 0.125;

/** A planning note grows at most this much over its chosen width to fill its row. */
const MAX_NOTE_STRETCH = 1.25;

/** Chosen note width of a display mode: the smallest a note gets. */
export function noteWidthRem(mode: DisplayMode): number {
  return NOTE_WIDTH_REM[mode];
}

/** Width of a list holding `notes` notes per row, of the mode's width or of `noteRem`. */
export function notesWidthRem(
  mode: DisplayMode,
  notes: number,
  noteRem = NOTE_WIDTH_REM[mode],
): number {
  return notes * noteRem + (notes - 1) * NOTE_GAP_REM;
}

/** Width of a sprint column holding `notes` notes per row. */
export function sprintColumnRem(
  mode: DisplayMode,
  notes = 2,
  noteRem = NOTE_WIDTH_REM[mode],
): number {
  return notesWidthRem(mode, notes, noteRem) + SPRINT_FRAME_REM;
}

/** Notes per row of the planning columns, sized with the chosen note width. */
export interface PlanningRow {
  /** 0 when the backlog column is hidden. */
  readonly backlogNotes: number;
  readonly sprints: number;
  readonly notesPerSprint: number;
}

/**
 * Note width in rem that makes the backlog and sprint columns of `row` fill `columnsPx`: whole
 * notes leave up to a note of room after the last sprint column, shared out here between all the
 * notes of the row. Never under the chosen width, never over a quarter more (wider windows keep
 * some room).
 */
export function stretchedNoteRem(
  columnsPx: number,
  mode: DisplayMode,
  row: PlanningRow,
  remPx = 16,
): number {
  const chosen = NOTE_WIDTH_REM[mode];
  const notes = row.backlogNotes + row.sprints * row.notesPerSprint;
  if (notes === 0) {
    return chosen;
  }
  const backlogGaps =
    row.backlogNotes > 0 ? (row.backlogNotes - 1) * NOTE_GAP_REM + COLUMN_GAP_REM : 0;
  const sprintFrames =
    row.sprints * (SPRINT_FRAME_REM + (row.notesPerSprint - 1) * NOTE_GAP_REM) +
    (row.sprints - 1) * COLUMN_GAP_REM;
  // The measure is whole px: one px less keeps the stretched columns from overflowing it. Quarter
  // px widths: browsers that lay out in their own sub-pixel units still fit an exact row.
  const fillPx = (columnsPx - MEASURE_SLACK_PX - (backlogGaps + sprintFrames) * remPx) / notes;
  const fill = Math.floor(fillPx * 4) / 4 / remPx;
  return Math.min(Math.max(fill, chosen), chosen * MAX_NOTE_STRETCH);
}

/**
 * Notes per row of the backlog column when the backlog and the sprints share `columnsPx`. Widths
 * step by whole notes, so no column ends in an empty band wider than a note: the backlog holds two
 * notes while the sprint columns keep two each (one in a narrow window), the sprint columns take
 * whole notes, and the backlog takes what they leave. A list row takes any width: two notes' worth.
 */
export function backlogNotesPerRow(columnsPx: number, mode: DisplayMode, remPx = 16): number {
  const width = columnsPx / remPx;
  const withGap = (notes: number) => notesWidthRem(mode, notes) + COLUMN_GAP_REM;
  const preferred = width - withGap(2) >= sprintColumnRem(mode) ? 2 : 1;
  if (mode === 'list') {
    return preferred;
  }
  const area = width - withGap(preferred);
  const count = visibleSprintCount(area * remPx, remPx, sprintColumnRem(mode));
  const perColumn = sprintNotesPerRow(area * remPx, count, mode, remPx);
  const sprints = count * sprintColumnRem(mode, perColumn) + (count - 1) * COLUMN_GAP_REM;
  const spare = width - sprints - COLUMN_GAP_REM;
  return Math.max(preferred, Math.floor((spare + NOTE_GAP_REM) / noteStepRem(mode)));
}

/**
 * Notes per row of each of `count` sprint columns sharing `areaPx`, at least one. The columns are
 * that many notes wide: the room left over, under one note, stays empty after them.
 */
export function sprintNotesPerRow(
  areaPx: number,
  count: number,
  mode: DisplayMode,
  remPx = 16,
): number {
  const column = ((areaPx + MEASURE_SLACK_PX) / remPx - (count - 1) * COLUMN_GAP_REM) / count;
  return Math.max(1, Math.floor((column - SPRINT_FRAME_REM + NOTE_GAP_REM) / noteStepRem(mode)));
}

function noteStepRem(mode: DisplayMode): number {
  return NOTE_WIDTH_REM[mode] + NOTE_GAP_REM;
}

/**
 * A sprint column holds two small sticky notes per row (2 x 11.375rem + 0.5rem gap, 2 x 0.4375rem
 * padding and the 1px border), as a legacy column does at 1280px; narrower, a second column is not
 * worth showing. With this padding, 3 columns (1196px) still fit the 1200px area of a 1280px window
 * without the backlog column.
 */
export const SPRINT_COLUMN_MIN_REM = sprintColumnRem('small');

/** How many sprint columns of `columnRem` fit the width (in px) of the sprint area, from 1 to 6. */
export function visibleSprintCount(
  widthPx: number,
  remPx = 16,
  columnRem = SPRINT_COLUMN_MIN_REM,
): number {
  const column = columnRem * remPx;
  const gap = COLUMN_GAP_REM * remPx;
  const fit = Math.floor((widthPx + MEASURE_SLACK_PX + gap) / (column + gap));
  return Math.min(Math.max(fit, 1), MAX_VISIBLE_SPRINTS);
}

/** First visible sprint, kept inside the list: the last page is full when there is enough. */
export function clampSprintStart(start: number, visible: number, total: number): number {
  return Math.min(Math.max(start, 0), Math.max(total - visible, 0));
}

/** Distance in px from a sprint column start to the next: equal columns and a fixed gap. */
export function sprintStep(widthPx: number, visible: number, remPx = 16): number {
  return widthPx > 0 ? (widthPx + COLUMN_GAP_REM * remPx) / visible : 0;
}

/** First visible sprint for a scroll position of the strip: the column nearest to its start. */
export function sprintStartAt(scrollLeft: number, step: number): number {
  return step > 0 ? Math.max(Math.round(scrollLeft / step), 0) : 0;
}

/** Sprint columns `[from, to)` rendered with their stories. */
export interface SprintRange {
  readonly from: number;
  readonly to: number;
}

/**
 * The page and one column on each side: a column entering the page during a drag scroll already
 * shows its stories.
 */
export function renderedSprints(start: number, visible: number, total: number): SprintRange {
  return { from: Math.max(start - 1, 0), to: Math.min(start + visible + 1, total) };
}

export function joinRanges(a: SprintRange, b: SprintRange): SprintRange {
  return { from: Math.min(a.from, b.from), to: Math.max(a.to, b.to) };
}
