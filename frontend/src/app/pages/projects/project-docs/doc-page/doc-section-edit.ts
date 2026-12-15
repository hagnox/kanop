// SPDX-License-Identifier: AGPL-3.0-only
import { DocSection } from '../../../../model/doc';

/** One section of the page open in the editor, and the text it replaces when saved. */
export interface SectionEdit {
  readonly anchor: string;
  /** The text before the first heading (level 0), found by its level: a heading may be "Intro". */
  readonly intro: boolean;
  readonly heading: string;
  /** The section as read from the server. */
  readonly original: string;
  /**
   * For the intro, the first line of the section after it, sent with it: the fragment request needs
   * a text found once in the page, and the intro's text may come back further down.
   */
  readonly nextLine: string;
  readonly baseVersion: number;
}

/**
 * The section under the heading with this anchor. The intro (text before the first heading, level 0)
 * has the anchor `intro` too, like a heading titled "Intro": it is never the section of a heading.
 */
export function headingSection(
  sections: readonly DocSection[],
  anchor: string,
): DocSection | undefined {
  return sections.find((section) => section.level > 0 && section.anchor === anchor);
}

/** What a pencil names: the intro, or the heading with this anchor. */
export type SectionTarget = Pick<SectionEdit, 'anchor' | 'intro'>;

/** The section a pencil names, in the page as read now. */
export function findSection(
  sections: readonly DocSection[],
  target: SectionTarget,
): DocSection | undefined {
  return target.intro
    ? sections.find((section) => section.level === 0)
    : headingSection(sections, target.anchor);
}

const TRAILING_NEWLINES = /\n*$/;

export function sectionEdit(
  section: DocSection,
  baseVersion: number,
  sections: readonly DocSection[],
): SectionEdit {
  const intro = section.level === 0;
  const next = intro ? sections[sections.indexOf(section) + 1] : undefined;
  return {
    anchor: section.anchor,
    intro,
    heading: section.heading,
    original: section.text,
    nextLine: next ? /^[^\n]*\n?/.exec(next.text)![0] : '',
    baseVersion,
  };
}

/** The fragment request's texts: the section as read and the edited one, in the same context. */
export function sectionFragment(
  section: SectionEdit,
  draft: string,
): { original: string; replacement: string } {
  return {
    original: section.original + section.nextLine,
    replacement: sectionReplacement(draft, section.original) + section.nextLine,
  };
}

/** The text shown in the editor: the section without the blank lines that separate it from the next. */
export function sectionDraft(original: string): string {
  return original.replace(TRAILING_NEWLINES, '');
}

/**
 * The text saved in place of the section: the edited text with the original's blank lines after
 * it, so that the next heading stays on a line of its own whatever the editor left at the end.
 */
export function sectionReplacement(draft: string, original: string): string {
  return draft.replace(TRAILING_NEWLINES, '') + (TRAILING_NEWLINES.exec(original)?.[0] ?? '');
}
