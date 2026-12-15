// SPDX-License-Identifier: AGPL-3.0-only
import {
  DEFAULT_STORY_PATTERN,
  DEFAULT_TASK_PATTERN,
  SCM_LIMITS,
  ScmSettings,
} from '../../model/scm';

const PATTERN_FORMAT = /^(?:[A-Za-z0-9_#/.:-]|\{prefix\}|\{uid\})+$/;

function count(text: string, part: string): number {
  return text.split(part).length - 1;
}

/** Mirrors the server rule: literal text, `{uid}` exactly once, `{prefix}` at most once. */
export function isValidPattern(pattern: string): boolean {
  return (
    pattern.length > 0 &&
    pattern.length <= SCM_LIMITS.pattern &&
    PATTERN_FORMAT.test(pattern) &&
    count(pattern, '{uid}') === 1 &&
    count(pattern, '{prefix}') <= 1
  );
}

/** What the reference of item number `uid` looks like in a commit message or a branch name. */
export function referenceExample(pattern: string, prefix: string, uid: number): string {
  return pattern.replaceAll('{prefix}', prefix).replaceAll('{uid}', String(uid));
}

/** Without readable settings (members cannot read them) the defaults apply. */
export function referenceOf(
  settings: Pick<ScmSettings, 'effectivePrefix' | 'storyPattern' | 'taskPattern'> | null,
  pkey: string,
  kind: 'STORY' | 'TASK',
  uid: number,
): string {
  const pattern =
    kind === 'STORY'
      ? (settings?.storyPattern ?? DEFAULT_STORY_PATTERN)
      : (settings?.taskPattern ?? DEFAULT_TASK_PATTERN);
  return referenceExample(pattern, settings?.effectivePrefix ?? pkey, uid);
}

/**
 * A reference for a sentence that may wrap, such as a dialog title: its hyphens become
 * non-breaking (U+2011), so the line never breaks inside it (`KAN-` then `T6`).
 */
export function unbroken(reference: string): string {
  return reference.replaceAll('-', '‑');
}
