// SPDX-License-Identifier: AGPL-3.0-only
import { WritableSignal, computed, signal } from '@angular/core';
import { DocSection } from '../../../../model/doc';
import { MarkdownOpenPart } from '../../../../shared/markdown-view/inline-parts';
import { SectionEdit, SectionTarget, sectionDraft } from './doc-section-edit';

/** What the server needs to write a new section. */
export interface DocSectionAddInput {
  readonly heading: string;
  readonly level: number;
  readonly text: string;
}

/** The section as the server writes it, for the preview and the clipboard. */
export function sectionMarkdown(section: DocSectionAddInput): string {
  const heading = section.heading.trim();
  const text = section.text.trim();
  return [heading && `${'#'.repeat(section.level)} ${heading}`, text].filter(Boolean).join('\n\n');
}

/** A section open in its editor on the page: its text as read and as typed since. */
export class SectionEditDraft {
  readonly kind = 'edit';
  readonly part: MarkdownOpenPart;
  readonly edit: WritableSignal<SectionEdit>;
  readonly body: WritableSignal<string>;
  readonly saving = signal(false);
  readonly dirty = computed(() => this.body() !== sectionDraft(this.edit().original));

  constructor(
    readonly target: SectionTarget,
    edit: SectionEdit,
  ) {
    this.part = { key: editKey(target), place: 'in', anchor: target.anchor, intro: target.intro };
    this.edit = signal(edit);
    this.body = signal(sectionDraft(edit.original));
  }

  /** The section as it is now on the server, in place of the text typed. */
  reset(edit: SectionEdit): void {
    this.edit.set(edit);
    this.body.set(sectionDraft(edit.original));
  }
}

/** A new section being written on the page, after the section it follows or at the end. */
export class SectionAddDraft {
  readonly kind = 'add';
  readonly part: MarkdownOpenPart;
  readonly heading = signal('');
  readonly level: WritableSignal<number>;
  readonly text = signal('');
  readonly saving = signal(false);
  readonly failed = signal(false);
  readonly submitted = signal(false);
  readonly dirty = computed(() => this.heading().trim() !== '' || this.text().trim() !== '');

  constructor(
    /** Null at the end of the page. */
    readonly target: SectionTarget | null,
    /** The section it follows as read when the editor opened: the server checks it is unchanged. */
    public after: DocSection | null,
    public baseVersion: number,
    level: number,
  ) {
    this.level = signal(level);
    this.part = target
      ? { key: addKey(target), place: 'after', anchor: target.anchor, intro: target.intro }
      : { key: addKey(null), place: 'end', anchor: '', intro: false };
  }

  input(): DocSectionAddInput {
    return { heading: this.heading().trim(), level: this.level(), text: this.text() };
  }
}

export type SectionDraft = SectionEditDraft | SectionAddDraft;

export function editKey(target: SectionTarget): string {
  return target.intro ? 'edit:intro' : `edit:${target.anchor}`;
}

/** Where a new section goes: the anchor it follows, `intro` or `end`. */
export function addSpot(target: SectionTarget | null): string {
  return !target ? 'end' : target.intro ? 'intro' : target.anchor;
}

export function addKey(target: SectionTarget | null): string {
  return `add:${addSpot(target)}`;
}

/** Equal lists of open parts: the page is rendered again only when one opens or closes. */
export function sameParts(a: readonly MarkdownOpenPart[], b: readonly MarkdownOpenPart[]): boolean {
  return a.length === b.length && a.every((part, i) => part.key === b[i].key);
}
