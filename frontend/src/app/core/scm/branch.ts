// SPDX-License-Identifier: AGPL-3.0-only
import { ValidationErrors } from '@angular/forms';
import { BadgeAppearance } from '../../model/backlog';
import { SCM_LIMITS, StoryBranch, StoryBranchStatus } from '../../model/scm';

const TEMPLATE_FORMAT = /^(?:[A-Za-z0-9._/-]|\{ref\}|\{uid\}|\{slug\})+$/;
const UNSAFE_REF = /[^A-Za-z0-9._/-]/g;
const MAX_BRANCH_LENGTH = 200;
const MAX_SLUG_LENGTH = 50;
const FALLBACK_SLUG = 'story';

function count(text: string, part: string): number {
  return text.split(part).length - 1;
}

/** git check-ref-format, for the characters a template and a reference may hold (server rule). */
export function isValidBranchName(name: string): boolean {
  if (
    name === '' ||
    name === '@' ||
    name.startsWith('/') ||
    name.startsWith('-') ||
    name.endsWith('/') ||
    name.endsWith('.') ||
    name.includes('..') ||
    name.includes('//') ||
    name.includes('@{') ||
    /[^A-Za-z0-9._/-]/.test(name)
  ) {
    return false;
  }
  return name
    .split('/')
    .every((component) => !component.startsWith('.') && !component.endsWith('.lock'));
}

/** The story name as the server puts it in `{slug}`: lower-case ASCII words joined by `-`. */
export function branchSlug(name: string, maxLength = MAX_SLUG_LENGTH): string {
  const limit = Math.min(MAX_SLUG_LENGTH, maxLength);
  let slug = name
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length > limit) {
    slug = slug.slice(0, limit).replace(/-+$/, '');
  }
  return slug === '' ? FALLBACK_SLUG.slice(0, limit) : slug;
}

/** The branch name of a story: a reference character git refuses becomes `-` (server rule). */
export function branchName(template: string, ref: string, uid: number, storyName: string): string {
  const withoutSlug = template
    .replaceAll('{ref}', ref.replace(UNSAFE_REF, '-'))
    .replaceAll('{uid}', String(uid));
  const room = Math.max(0, MAX_BRANCH_LENGTH - withoutSlug.length + '{slug}'.length);
  return withoutSlug.replaceAll('{slug}', branchSlug(storyName, room));
}

const PLACEHOLDERS = ['{ref}', '{uid}', '{slug}'] as const;

/** The first rule a branch template breaks, so the form can say what to fix. */
export type BranchTemplateProblem =
  | { rule: 'required' }
  | { rule: 'tooLong' }
  | { rule: 'characters' }
  | { rule: 'duplicate'; placeholder: string }
  | { rule: 'reference' }
  | { rule: 'gitName' };

/**
 * Mirrors the server: allowed characters and placeholders, each placeholder at most once, `{ref}`
 * or `{uid}`, and the name of an example story is a valid git branch name.
 */
export function branchTemplateProblem(template: string): BranchTemplateProblem | null {
  if (template.length === 0) {
    return { rule: 'required' };
  }
  if (template.length > SCM_LIMITS.branchTemplate) {
    return { rule: 'tooLong' };
  }
  if (!TEMPLATE_FORMAT.test(template)) {
    return { rule: 'characters' };
  }
  const duplicate = PLACEHOLDERS.find((placeholder) => count(template, placeholder) > 1);
  if (duplicate) {
    return { rule: 'duplicate', placeholder: duplicate };
  }
  if (!template.includes('{ref}') && !template.includes('{uid}')) {
    return { rule: 'reference' };
  }
  return isValidBranchName(branchName(template, 'KAN-12', 12, 'Example story'))
    ? null
    : { rule: 'gitName' };
}

export function isValidBranchTemplate(template: string): boolean {
  return branchTemplateProblem(template) === null;
}

/** `{ scmBranchTemplate: problem }` names the broken rule; blank is `required`. */
export function branchTemplateErrors(template: string): ValidationErrors | null {
  const problem = branchTemplateProblem(template.trim());
  if (problem === null) {
    return null;
  }
  return problem.rule === 'required' ? { required: true } : { scmBranchTemplate: problem };
}

export const BRANCH_STATUS_BADGE: Record<
  StoryBranchStatus,
  { appearance: BadgeAppearance; icon: string }
> = {
  CREATED: { appearance: 'positive', icon: '@tui.circle-check' },
  EXISTS: { appearance: 'info', icon: '@tui.git-branch' },
  FAILED: { appearance: 'negative', icon: '@tui.circle-x' },
};

export type BranchCounts = Record<StoryBranchStatus, number>;

export function branchCounts(results: readonly StoryBranch[]): BranchCounts {
  const counts: BranchCounts = { CREATED: 0, EXISTS: 0, FAILED: 0 };
  for (const result of results) {
    counts[result.status]++;
  }
  return counts;
}

/** Toast colour of a run: positive without failure, warning when some failed, else negative. */
export function branchesAppearance(counts: BranchCounts): 'positive' | 'warning' | 'negative' {
  if (counts.FAILED === 0) {
    return 'positive';
  }
  return counts.CREATED + counts.EXISTS > 0 ? 'warning' : 'negative';
}
