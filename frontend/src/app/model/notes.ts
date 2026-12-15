// SPDX-License-Identifier: AGPL-3.0-only
import { StoryType } from './backlog';

export type NotesFormat = 'MARKDOWN' | 'HTML';

export const NOTES_FORMATS: readonly NotesFormat[] = ['MARKDOWN', 'HTML'];

/** One block of the notes: the done stories matching its story type and tags, one line each. */
export interface NotesTemplateSection {
  header: string | null;
  footer: string | null;
  /** Null: every story type. */
  storyType: StoryType | null;
  /** Empty: every story; otherwise the stories carrying any of them. */
  tags: string[];
  lineTemplate: string;
}

export interface NotesTemplate {
  id: number;
  name: string;
  format: NotesFormat;
  header: string | null;
  footer: string | null;
  position: number;
  sections: NotesTemplateSection[];
}

/** The sections are the complete ordered list: an update replaces the previous one. */
export interface NotesTemplateRequest {
  name: string;
  format: NotesFormat;
  header: string | null;
  footer: string | null;
  sections: NotesTemplateSection[];
}

export interface GeneratedNotes {
  templateId: number;
  format: NotesFormat;
  /** Suggested name for saving the text, with the extension of the format. */
  fileName: string;
  text: string;
}

/** What notes are generated for. */
export interface NotesTarget {
  kind: 'release' | 'sprint';
  id: number;
}

/** Backend limits (`NotesTemplate`, `NotesTemplateSection`). */
export const NOTES_LIMITS = {
  name: 100,
  text: 5000,
  sectionText: 2000,
  sections: 20,
} as const;

/** Placeholders of the template header, footer and section texts. */
export const NOTES_PLACEHOLDERS = [
  '{project.key}',
  '{project.name}',
  '{release.name}',
  '{release.startDate}',
  '{release.endDate}',
  '{sprint.number}',
  '{sprint.goal}',
  '{sprint.startDate}',
  '{sprint.endDate}',
  '{sprint.deliveredVersion}',
] as const;

/** Placeholders a line template adds, filled from each listed story. */
export const NOTES_STORY_PLACEHOLDERS = [
  '{story.ref}',
  '{story.uid}',
  '{story.name}',
  '{story.type}',
  '{story.effort}',
  '{story.url}',
  '{story.feature}',
  '{story.sprint}',
] as const;

/** MIME type of a saved notes file. */
export const NOTES_MIME_TYPES: Readonly<Record<NotesFormat, string>> = {
  MARKDOWN: 'text/markdown',
  HTML: 'text/html',
};
