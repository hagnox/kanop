// SPDX-License-Identifier: AGPL-3.0-only
import {
  findSection,
  headingSection,
  sectionDraft,
  sectionEdit,
  sectionFragment,
  sectionReplacement,
} from './doc-section-edit';

describe('doc-section-edit', () => {
  const original = '## Setup\n\nRun it.\n\n';

  it('shows the section without its trailing blank lines', () => {
    expect(sectionDraft(original)).toBe('## Setup\n\nRun it.');
    expect(sectionDraft('## Last')).toBe('## Last');
  });

  it("saves the edited text followed by the original's trailing blank lines", () => {
    expect(sectionReplacement('## Setup\n\nRun it twice.', original)).toBe(
      '## Setup\n\nRun it twice.\n\n',
    );
    expect(sectionReplacement('## Setup\n\nRun it.\n\n\n\n', original)).toBe(original);
    expect(sectionReplacement('## Last edited\n', '## Last')).toBe('## Last edited');
  });

  it('never takes the intro for a heading with the same anchor', () => {
    const intro = { heading: '', level: 0, anchor: 'intro', text: 'Before.\n\n' };
    const heading = { heading: 'Intro', level: 2, anchor: 'intro', text: '## Intro\n\nInside.' };
    expect(headingSection([intro, heading], 'intro')).toBe(heading);
    expect(headingSection([intro], 'intro')).toBeUndefined();
  });

  it('finds the intro by its level and a heading by its anchor', () => {
    const intro = { heading: '', level: 0, anchor: 'intro', text: 'Before.\n\n' };
    const heading = { heading: 'Intro', level: 2, anchor: 'intro', text: '## Intro\n\nInside.' };
    expect(findSection([intro, heading], { anchor: '', intro: true })).toBe(intro);
    expect(findSection([intro, heading], { anchor: 'intro', intro: false })).toBe(heading);
    expect(findSection([heading], { anchor: '', intro: true })).toBeUndefined();
    expect(sectionEdit(intro, 2, [intro, heading]).intro).toBe(true);
  });

  it('keeps what the fragment request needs', () => {
    const setup = { heading: 'Setup', level: 2, anchor: 'setup', text: original };
    expect(sectionEdit(setup, 4, [setup])).toEqual({
      anchor: 'setup',
      intro: false,
      heading: 'Setup',
      original,
      nextLine: '',
      baseVersion: 4,
    });
  });

  it('sends the intro with the next heading line, so that a text repeated below is no match', () => {
    const intro = { heading: '', level: 0, anchor: 'intro', text: 'TODO.\n\n' };
    const a = { heading: 'A', level: 2, anchor: 'a', text: '## A\n\nStill TODO.' };
    expect(sectionFragment(sectionEdit(intro, 1, [intro, a]), 'Done.')).toEqual({
      original: 'TODO.\n\n## A\n',
      replacement: 'Done.\n\n## A\n',
    });
    const alone = { heading: '', level: 0, anchor: 'intro', text: 'Only.' };
    expect(sectionFragment(sectionEdit(alone, 1, [alone]), 'Both.')).toEqual({
      original: 'Only.',
      replacement: 'Both.',
    });
  });
});
