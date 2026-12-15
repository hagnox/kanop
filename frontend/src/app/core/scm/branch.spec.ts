// SPDX-License-Identifier: AGPL-3.0-only
import { storyBranch } from './testing';
import {
  branchCounts,
  branchName,
  branchSlug,
  branchTemplateErrors,
  branchTemplateProblem,
  branchesAppearance,
  isValidBranchName,
  isValidBranchTemplate,
} from './branch';

describe('branch', () => {
  it('slugs a story name like the server', () => {
    expect(branchSlug('Add the login form')).toBe('add-the-login-form');
    expect(branchSlug('  Réparer l’écran « Paramètres » !')).toBe('reparer-l-ecran-parametres');
    expect(branchSlug('***')).toBe('story');
    expect(branchSlug('a'.repeat(60))).toHaveLength(50);
    expect(branchSlug('abc def', 4)).toBe('abc');
  });

  it('builds the branch name of a story', () => {
    expect(branchName('feature/{ref}-{slug}', 'KAN-42', 42, 'Add the login form')).toBe(
      'feature/KAN-42-add-the-login-form',
    );
    expect(branchName('{uid}', 'KAN-42', 42, 'x')).toBe('42');
    expect(branchName('dev/{ref}', 'KAN#42', 42, 'x')).toBe('dev/KAN-42');
  });

  it('keeps the whole name within 200 characters', () => {
    const template = `${'a'.repeat(180)}/{ref}-{slug}`;
    expect(branchName(template, 'KAN-1', 1, 'b'.repeat(60)).length).toBeLessThanOrEqual(200);
  });

  it('follows the git ref name rules', () => {
    expect(isValidBranchName('feature/KAN-1-x')).toBe(true);
    for (const name of ['', '/a', 'a/', 'a.', 'a..b', 'a//b', '-a', 'a/.b', 'a.lock/b', 'a b']) {
      expect(isValidBranchName(name)).toBe(false);
    }
  });

  it('accepts the templates the server accepts', () => {
    expect(isValidBranchTemplate('feature/{ref}-{slug}')).toBe(true);
    expect(isValidBranchTemplate('{uid}')).toBe(true);
    expect(isValidBranchTemplate('kanop/{uid}-{slug}')).toBe(true);
  });

  it('refuses unusable templates', () => {
    expect(isValidBranchTemplate('feature/{slug}')).toBe(false);
    expect(isValidBranchTemplate('{ref}-{ref}')).toBe(false);
    expect(isValidBranchTemplate('{ref}-{slug}-{slug}')).toBe(false);
    expect(isValidBranchTemplate('feature {ref}')).toBe(false);
    expect(isValidBranchTemplate('{name}/{ref}')).toBe(false);
    expect(isValidBranchTemplate('/{ref}')).toBe(false);
    expect(isValidBranchTemplate('{ref}..x')).toBe(false);
    expect(isValidBranchTemplate(`${'a'.repeat(96)}{uid}`)).toBe(false);
  });

  it('names the rule a template breaks', () => {
    expect(branchTemplateProblem('')).toEqual({ rule: 'required' });
    expect(branchTemplateProblem(`${'a'.repeat(96)}{uid}`)).toEqual({ rule: 'tooLong' });
    expect(branchTemplateProblem('feature {ref}')).toEqual({ rule: 'characters' });
    expect(branchTemplateProblem('{name}/{ref}')).toEqual({ rule: 'characters' });
    expect(branchTemplateProblem('{ref}-{slug}-{slug}')).toEqual({
      rule: 'duplicate',
      placeholder: '{slug}',
    });
    expect(branchTemplateProblem('feature/{slug}')).toEqual({ rule: 'reference' });
    expect(branchTemplateProblem('/{ref}')).toEqual({ rule: 'gitName' });
    expect(branchTemplateProblem('feature/{ref}')).toBeNull();
  });

  it('gives form errors', () => {
    expect(branchTemplateErrors(' ')).toEqual({ required: true });
    expect(branchTemplateErrors('{slug}')).toEqual({ scmBranchTemplate: { rule: 'reference' } });
    expect(branchTemplateErrors(' {ref} ')).toBeNull();
  });

  it('counts the results and picks the toast colour', () => {
    const created = storyBranch();
    const exists = storyBranch({ status: 'EXISTS' });
    const failed = storyBranch({ status: 'FAILED', code: 'SCM_FORGE_UNAVAILABLE' });
    expect(branchCounts([created, exists, failed])).toEqual({ CREATED: 1, EXISTS: 1, FAILED: 1 });
    expect(branchesAppearance(branchCounts([created, exists]))).toBe('positive');
    expect(branchesAppearance(branchCounts([created, failed]))).toBe('warning');
    expect(branchesAppearance(branchCounts([failed]))).toBe('negative');
  });
});
