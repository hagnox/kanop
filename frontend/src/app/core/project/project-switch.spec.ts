// SPDX-License-Identifier: AGPL-3.0-only
import { projectPageOf, switchProjectUrl } from './project-switch';

describe('projectPageOf', () => {
  it('reads the window of a project page, without query, fragment or sub path', () => {
    expect(projectPageOf('/projects/KAN/board')).toBe('board');
    expect(projectPageOf('/projects/12/board')).toBe('board');
    expect(projectPageOf('/projects/12/backlog?story=4&tab=tasks')).toBe('backlog');
    expect(projectPageOf('/projects/12/planning#top')).toBe('planning');
    expect(projectPageOf('/projects/12/settings/forges')).toBe('settings');
  });

  it('is null outside a project window', () => {
    expect(projectPageOf('/projects/12')).toBeNull();
    expect(projectPageOf('/projects')).toBeNull();
    expect(projectPageOf('/profile/tokens')).toBeNull();
  });
});

describe('switchProjectUrl', () => {
  const scrum = { pkey: 'SCR', type: 'SCRUM' as const };
  const kanban = { pkey: 'KBN', type: 'KANBAN' as const };

  it('opens the same window in the other project', () => {
    for (const page of ['backlog', 'planning', 'board', 'features', 'members', 'settings']) {
      expect(switchProjectUrl(`/projects/OLD/${page}`, scrum)).toBe(`/projects/SCR/${page}`);
    }
    for (const page of ['backlog', 'features', 'kanban', 'members', 'settings']) {
      expect(switchProjectUrl(`/projects/OLD/${page}`, kanban)).toBe(`/projects/KBN/${page}`);
    }
  });

  it('drops the open item, its tab and the sprint of the old project', () => {
    expect(switchProjectUrl('/projects/OLD/backlog?story=42&tab=tests', scrum)).toBe(
      '/projects/SCR/backlog',
    );
    expect(switchProjectUrl('/projects/OLD/board?sprint=3&task=9', scrum)).toBe(
      '/projects/SCR/board',
    );
    expect(switchProjectUrl('/projects/OLD/planning?release=2&sprint=5#x', scrum)).toBe(
      '/projects/SCR/planning',
    );
  });

  it('falls back to the project home when the window does not exist for its type', () => {
    expect(switchProjectUrl('/projects/OLD/board', kanban)).toBe('/projects/KBN');
    expect(switchProjectUrl('/projects/OLD/planning?sprint=2', kanban)).toBe('/projects/KBN');
    expect(switchProjectUrl('/projects/OLD/kanban', scrum)).toBe('/projects/SCR');
  });

  it('treats a project without type as Scrum', () => {
    expect(switchProjectUrl('/projects/OLD/board', { pkey: 'NEW' })).toBe('/projects/NEW/board');
    expect(switchProjectUrl('/projects/OLD/kanban', { pkey: 'NEW' })).toBe('/projects/NEW');
  });

  it('opens the project home from a page outside a project window', () => {
    expect(switchProjectUrl('/projects/OLD', scrum)).toBe('/projects/SCR');
    expect(switchProjectUrl('/profile', scrum)).toBe('/projects/SCR');
    expect(switchProjectUrl('/projects/OLD/unknown', scrum)).toBe('/projects/SCR');
  });
});
