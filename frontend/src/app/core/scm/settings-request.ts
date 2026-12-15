// SPDX-License-Identifier: AGPL-3.0-only
import { ValidationErrors } from '@angular/forms';
import { RELEASE_TAG_VERSION, SCM_LIMITS, ScmSettings, ScmSettingsRequest } from '../../model/scm';
import { isValidPattern } from './reference';

export const KEYWORD_FORMAT = /^[\p{L}\p{M}' -]+$/u;
export const PREFIX_FORMAT = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

export interface ScmSettingsFormValue {
  prefix: string;
  storyPattern: string;
  taskPattern: string;
  closingKeywords: string[];
  branchTemplate: string;
  commentOnReviews: boolean;
  releaseTagPattern: string;
}

/** Same rule as the server: git ref characters around `{version}`, which appears once. */
export const RELEASE_TAG_PATTERN_FORMAT = /^[A-Za-z0-9._/-]*\{version\}[A-Za-z0-9._/-]*$/;

/** The server stores keywords lower case and once each; the form sends them that way. */
export function normalizeKeywords(keywords: readonly string[]): string[] {
  return [...new Set(keywords.map((keyword) => keyword.trim().toLowerCase()).filter(Boolean))];
}

/** A blank prefix means the project key. */
export function settingsRequest(value: ScmSettingsFormValue): ScmSettingsRequest {
  return {
    prefix: value.prefix.trim() === '' ? null : value.prefix.trim(),
    storyPattern: value.storyPattern.trim(),
    taskPattern: value.taskPattern.trim(),
    closingKeywords: normalizeKeywords(value.closingKeywords),
    branchTemplate: value.branchTemplate.trim(),
    commentOnReviews: value.commentOnReviews,
    releaseTagPattern: value.releaseTagPattern.trim(),
  };
}

export function settingsFormValue(settings: ScmSettings): ScmSettingsFormValue {
  return {
    prefix: settings.prefix ?? '',
    storyPattern: settings.storyPattern,
    taskPattern: settings.taskPattern,
    closingKeywords: settings.closingKeywords,
    branchTemplate: settings.branchTemplate,
    commentOnReviews: settings.commentOnReviews,
    releaseTagPattern: settings.releaseTagPattern,
  };
}

export function prefixErrors(prefix: string): ValidationErrors | null {
  const text = prefix.trim();
  if (text === '') {
    return null;
  }
  if (text.length > SCM_LIMITS.prefix) {
    return { maxlength: { requiredLength: SCM_LIMITS.prefix } };
  }
  return PREFIX_FORMAT.test(text) ? null : { pattern: true };
}

export function patternErrors(pattern: string): ValidationErrors | null {
  const text = pattern.trim();
  if (text === '') {
    return { required: true };
  }
  return isValidPattern(text) ? null : { scmPattern: true };
}

export function releaseTagPatternErrors(pattern: string): ValidationErrors | null {
  const text = pattern.trim();
  if (text === '') {
    return { required: true };
  }
  if (text.length > SCM_LIMITS.releaseTagPattern) {
    return { maxlength: { requiredLength: SCM_LIMITS.releaseTagPattern } };
  }
  return RELEASE_TAG_PATTERN_FORMAT.test(text) ? null : { scmReleaseTag: true };
}

/** The tag of an example release under the pattern, e.g. `v1.2.0`. */
export function releaseTagExample(pattern: string, version: string): string {
  return pattern.trim().replace(RELEASE_TAG_VERSION, version);
}

export function keywordsErrors(keywords: readonly string[]): ValidationErrors | null {
  if (normalizeKeywords(keywords).length > SCM_LIMITS.keywords) {
    return { maxlength: { requiredLength: SCM_LIMITS.keywords } };
  }
  const bad = keywords.some(
    (keyword) =>
      keyword.trim() !== '' &&
      (keyword.trim().length > SCM_LIMITS.keyword || !KEYWORD_FORMAT.test(keyword.trim())),
  );
  return bad ? { scmKeyword: true } : null;
}
