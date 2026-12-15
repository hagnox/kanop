// SPDX-License-Identifier: AGPL-3.0-only
import { hasRef, isProjectRef, projectRefOf, storyPagePath } from './project-ref';

describe('project references', () => {
  it('reads a key or an id from a URL segment, nothing else', () => {
    expect(projectRefOf('KAN')).toBe('KAN');
    expect(projectRefOf('kan')).toBe('kan');
    expect(projectRefOf('12')).toBe(12);
    expect(projectRefOf('0')).toBeNull();
    expect(projectRefOf('')).toBeNull();
    expect(projectRefOf(null)).toBeNull();
    expect(projectRefOf('a/b')).toBeNull();
    expect(projectRefOf('..')).toBeNull();
  });

  it('matches a project by key, whatever the case, or by id', () => {
    const project = { id: 5, pkey: 'KAN' };
    expect(isProjectRef(project, 'KAN')).toBe(true);
    expect(isProjectRef(project, 'kan')).toBe(true);
    expect(isProjectRef(project, 5)).toBe(true);
    expect(isProjectRef(project, 'PAY')).toBe(false);
    expect(isProjectRef(project, 6)).toBe(false);
  });

  it('matches a sprint by reference or by the id of an older link', () => {
    const sprint = { id: 33, ref: 'S7' };
    expect(hasRef(sprint, 'S7')).toBe(true);
    expect(hasRef(sprint, 's7')).toBe(true);
    expect(hasRef(sprint, '33')).toBe(true);
    expect(hasRef(sprint, '7')).toBe(false);
    expect(hasRef(sprint, null)).toBe(false);
  });

  it('builds the page path of a story from its reference', () => {
    expect(storyPagePath('KAN-12')).toBe('/projects/KAN/stories/12');
  });
});
