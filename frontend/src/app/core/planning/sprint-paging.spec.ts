// SPDX-License-Identifier: AGPL-3.0-only
import {
  SPRINT_COLUMN_MIN_REM,
  backlogNotesPerRow,
  clampSprintStart,
  joinRanges,
  notesWidthRem,
  renderedSprints,
  sprintColumnRem,
  sprintNotesPerRow,
  sprintStartAt,
  sprintStep,
  stretchedNoteRem,
  visibleSprintCount,
} from './sprint-paging';

describe('sprint paging', () => {
  const column = SPRINT_COLUMN_MIN_REM * 16;

  it('shows 1 to 6 columns by the width of the sprint area', () => {
    expect(visibleSprintCount(0)).toBe(1);
    expect(visibleSprintCount(column + 16)).toBe(1);
    expect(visibleSprintCount(2 * column + 16 - 2)).toBe(1);
    // A measured width rounds to whole px: 1 px short still fits.
    expect(visibleSprintCount(2 * column + 16 - 1)).toBe(2);
    expect(visibleSprintCount(2 * column + 16)).toBe(2);
    expect(visibleSprintCount(3 * column + 2 * 16)).toBe(3);
    expect(visibleSprintCount(6 * column + 5 * 16)).toBe(6);
    expect(visibleSprintCount(10_000)).toBe(6);
  });

  // Sprint area widths measured with the U.12 notes (backlog column 23.25rem), backlog column shown
  // or hidden: 3 columns of two notes per row need 1196px, the area at 1280 without it is 1200.
  it('fits 2 sprints at 1280 and 1440, 3 at 1920 or without the backlog, 1 at 768', () => {
    expect(visibleSprintCount(812)).toBe(2);
    expect(visibleSprintCount(972)).toBe(2);
    expect(visibleSprintCount(1400)).toBe(3);
    expect(visibleSprintCount(1200)).toBe(3);
    expect(visibleSprintCount(300)).toBe(1);
  });

  it('sizes the lists and sprint columns by the notes they hold', () => {
    expect(notesWidthRem('small', 2)).toBe(23.25);
    expect(notesWidthRem('grid', 2)).toBe(26.125);
    expect(notesWidthRem('grid', 1)).toBe(12.8125);
    expect(sprintColumnRem('small')).toBe(24.25);
    expect(sprintColumnRem('grid')).toBe(27.125);
  });

  // Rem widths of the backlog and sprint area together: the sprint columns hold whole notes and the
  // backlog takes what they leave, so the leftover is less than a note in all.
  it('gives the backlog two notes, one when the sprints would keep less than two', () => {
    const px = (rem: number) => rem * 16;
    expect(backlogNotesPerRow(px(23.25 + 1 + 24.25), 'small')).toBe(2);
    expect(backlogNotesPerRow(px(23.25 + 1 + 24.25 - 1), 'small')).toBe(1);
    expect(backlogNotesPerRow(px(26.125 + 1 + 27.125), 'grid')).toBe(2);
    expect(backlogNotesPerRow(px(40), 'grid')).toBe(1);
  });

  it('gives the backlog the room the sprint columns leave, in whole notes', () => {
    for (const mode of ['small', 'grid'] as const) {
      for (let rem = 55; rem <= 320; rem += 3.7) {
        const notes = backlogNotesPerRow(rem * 16, mode);
        expect(notes).toBeGreaterThanOrEqual(2);
        const area = rem - notesWidthRem(mode, notes) - 1;
        const count = visibleSprintCount(area * 16, 16, sprintColumnRem(mode));
        const column = (area - (count - 1)) / count;
        const note = notesWidthRem(mode, 2) - notesWidthRem(mode, 1);
        const used = sprintColumnRem(mode, Math.floor((column - 1 + 0.5) / note));
        expect((column - used) * count).toBeLessThan(note);
      }
    }
  });

  it('fits whole notes in each sprint column, at least one', () => {
    // 1280 px window, small notes: a 572 px area holds one column of two notes, the rest stays empty.
    expect(sprintNotesPerRow(572, 1, 'small')).toBe(2);
    expect(sprintNotesPerRow(sprintColumnRem('small', 3) * 16, 1, 'small')).toBe(3);
    expect(sprintNotesPerRow(2 * 24.25 * 16 + 16, 2, 'small')).toBe(2);
    expect(sprintNotesPerRow(100, 1, 'grid')).toBe(1);
    // The backlog took all the spare room and the area measures a fraction of a px short.
    expect(sprintNotesPerRow(sprintColumnRem('small', 2) * 16 - 0.6, 1, 'small')).toBe(2);
    expect(sprintNotesPerRow(2 * sprintColumnRem('grid', 3) * 16 + 16 - 1, 2, 'grid')).toBe(3);
  });

  it('keeps two list rows of backlog whatever the width', () => {
    expect(backlogNotesPerRow(3000, 'list')).toBe(2);
  });

  it('shows fewer, wider sprint columns with large notes', () => {
    const large = sprintColumnRem('grid');
    expect(visibleSprintCount(1200, 16, large)).toBe(2);
    expect(visibleSprintCount(1400, 16, large)).toBe(3);
    expect(visibleSprintCount(850, 16, large)).toBe(1);
  });

  it('follows the root font size', () => {
    expect(visibleSprintCount(500, 16)).toBe(1);
    expect(visibleSprintCount(500, 10)).toBe(2);
  });

  it('keeps the first visible sprint inside the list', () => {
    expect(clampSprintStart(5, 3, 7)).toBe(4);
    expect(clampSprintStart(-1, 3, 7)).toBe(0);
    expect(clampSprintStart(2, 3, 2)).toBe(0);
    expect(clampSprintStart(1, 3, 0)).toBe(0);
  });

  it('derives the distance between column starts from the area width and the gap', () => {
    expect(sprintStep(848, 2)).toBe(432);
    expect(sprintStep(1436, 3, 16)).toBe(484);
    expect(sprintStep(0, 3)).toBe(0);
  });

  it('takes the column nearest to the scroll position as the first visible one', () => {
    expect(sprintStartAt(0, 432)).toBe(0);
    expect(sprintStartAt(215, 432)).toBe(0);
    expect(sprintStartAt(217, 432)).toBe(1);
    expect(sprintStartAt(1290, 432)).toBe(3);
    expect(sprintStartAt(-4, 432)).toBe(0);
    expect(sprintStartAt(120, 0)).toBe(0);
  });

  it('renders the stories of the page and of one column on each side', () => {
    expect(renderedSprints(0, 2, 25)).toEqual({ from: 0, to: 3 });
    expect(renderedSprints(5, 3, 25)).toEqual({ from: 4, to: 9 });
    expect(renderedSprints(23, 2, 25)).toEqual({ from: 22, to: 25 });
    expect(renderedSprints(0, 3, 2)).toEqual({ from: 0, to: 2 });
  });

  // Width of the backlog and sprint columns of `row` with notes of `noteRem`.
  const rowRem = (
    mode: 'small' | 'grid',
    row: { b: number; s: number; p: number },
    noteRem: number,
  ) =>
    (row.b > 0 ? notesWidthRem(mode, row.b, noteRem) + 1 : 0) +
    row.s * sprintColumnRem(mode, row.p, noteRem) +
    (row.s - 1);

  it('stretches the notes to fill the row, by at most a quarter', () => {
    for (const mode of ['small', 'grid'] as const) {
      const chosen = notesWidthRem(mode, 1);
      for (let rem = 55; rem <= 320; rem += 3.7) {
        const px = rem * 16;
        const b = backlogNotesPerRow(px, mode);
        const area = px - (notesWidthRem(mode, b) + 1) * 16;
        const s = visibleSprintCount(area, 16, sprintColumnRem(mode));
        const p = sprintNotesPerRow(area, s, mode);
        const note = stretchedNoteRem(px, mode, { backlogNotes: b, sprints: s, notesPerSprint: p });
        expect(note).toBeGreaterThanOrEqual(chosen);
        expect(note).toBeLessThanOrEqual(chosen * 1.25);
        const used = rowRem(mode, { b, s, p }, note) * 16;
        expect(used).toBeLessThanOrEqual(px);
        if (note < chosen * 1.25) {
          expect(px - used).toBeLessThanOrEqual(1 + (b + s * p) / 4);
        }
      }
    }
  });

  it('keeps the chosen width when the row is already full', () => {
    const px = rowRem('small', { b: 2, s: 1, p: 2 }, 11.375) * 16;
    expect(
      stretchedNoteRem(px + 1, 'small', { backlogNotes: 2, sprints: 1, notesPerSprint: 2 }),
    ).toBe(11.375);
    expect(stretchedNoteRem(px, 'small', { backlogNotes: 2, sprints: 1, notesPerSprint: 2 })).toBe(
      11.375,
    );
  });

  it('stretches the sprint notes alone when the backlog is hidden', () => {
    const px = 1200;
    const note = stretchedNoteRem(px, 'small', { backlogNotes: 0, sprints: 3, notesPerSprint: 2 });
    expect(note).toBeGreaterThan(11.375);
    const left = px - rowRem('small', { b: 0, s: 3, p: 2 }, note) * 16;
    expect(left).toBeGreaterThanOrEqual(1);
    expect(left).toBeLessThan(1 + 6 / 4);
  });

  it('joins the ranges a drag scrolled through', () => {
    expect(joinRanges({ from: 0, to: 3 }, { from: 4, to: 7 })).toEqual({ from: 0, to: 7 });
    expect(joinRanges({ from: 2, to: 5 }, { from: 1, to: 4 })).toEqual({ from: 1, to: 5 });
  });
});
