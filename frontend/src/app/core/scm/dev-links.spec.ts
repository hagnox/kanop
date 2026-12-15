// SPDX-License-Identifier: AGPL-3.0-only
import {
  CI_BADGE,
  byRepositoryPath,
  devLinkBadge,
  devLinkKey,
  devLinkTitle,
  groupDevLinks,
  safeUrl,
} from './dev-links';
import { devLink } from './testing';

describe('dev links', () => {
  it('groups by kind in the order issues, branches, reviews, commits and drops empty groups', () => {
    const groups = groupDevLinks([
      devLink({ id: 1, kind: 'COMMIT' }),
      devLink({ id: 2, kind: 'REVIEW', externalKey: '7' }),
      devLink({ id: 3, kind: 'COMMIT' }),
      devLink({ id: 4, kind: 'ISSUE', externalKey: '12' }),
    ]);
    expect(groups.map((group) => group.kind)).toEqual(['ISSUE', 'REVIEW', 'COMMIT']);
    expect(groups[2].links.map((link) => link.id)).toEqual([1, 3]);
    expect(groupDevLinks([])).toEqual([]);
  });

  it('lists branches by repository path, newest first within a repository', () => {
    const [branches] = groupDevLinks([
      devLink({ id: 1, kind: 'BRANCH', repositoryPath: 'kanop-test/frontend' }),
      devLink({ id: 2, kind: 'BRANCH', repositoryPath: 'kanop-test/backend' }),
      devLink({ id: 3, kind: 'BRANCH', repositoryPath: 'kanop-test/frontend' }),
    ]);
    expect(branches.links.map((link) => link.id)).toEqual([2, 1, 3]);
    expect([{ repositoryPath: 'b' }, { repositoryPath: 'a' }].sort(byRepositoryPath)).toEqual([
      { repositoryPath: 'a' },
      { repositoryPath: 'b' },
    ]);
  });

  it('drops a title that only repeats the key', () => {
    const name = 'feature/KAN-1-login';
    expect(devLinkTitle(devLink({ kind: 'BRANCH', externalKey: name, title: name }))).toBeNull();
    expect(devLinkTitle(devLink({ kind: 'BRANCH', externalKey: name, title: ' ' }))).toBeNull();
    expect(devLinkTitle(devLink({ kind: 'REVIEW', externalKey: '7', title: '#7' }))).toBeNull();
    expect(devLinkTitle(devLink({ kind: 'REVIEW', externalKey: '7', title: 'KAN-1 Login' }))).toBe(
      'KAN-1 Login',
    );
  });

  it('shows a short hash, a review number or a branch name', () => {
    expect(devLinkKey(devLink({ kind: 'COMMIT', externalKey: 'a1b2c3d4e5f6' }))).toBe('a1b2c3d');
    expect(devLinkKey(devLink({ kind: 'REVIEW', externalKey: '12' }))).toBe('#12');
    expect(devLinkKey(devLink({ kind: 'ISSUE', externalKey: '30' }))).toBe('#30');
    expect(devLinkKey(devLink({ kind: 'BRANCH', externalKey: 'feature/KAN-1-login' }))).toBe(
      'feature/KAN-1-login',
    );
  });

  it('only keeps http(s) addresses', () => {
    expect(safeUrl('https://github.com/a/b')).toBe('https://github.com/a/b');
    expect(safeUrl('http://127.0.0.1:8929/a')).toBe('http://127.0.0.1:8929/a');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl(null)).toBeNull();
  });

  it('badges reviews by state and deleted branches only', () => {
    expect(devLinkBadge({ kind: 'REVIEW', state: 'MERGED' })?.appearance).toBe('positive');
    expect(devLinkBadge({ kind: 'REVIEW', state: 'OPEN' })?.appearance).toBe('info');
    expect(devLinkBadge({ kind: 'REVIEW', state: 'CLOSED' })?.appearance).toBe('negative');
    expect(devLinkBadge({ kind: 'BRANCH', state: 'DELETED' })?.appearance).toBe('neutral');
    expect(devLinkBadge({ kind: 'BRANCH', state: 'ACTIVE' })).toBeNull();
    expect(devLinkBadge({ kind: 'COMMIT', state: 'ACTIVE' })).toBeNull();
    expect(devLinkBadge({ kind: 'ISSUE', state: 'OPEN' })).toBeNull();
  });

  it('badges a failed CI as negative and a passed one as positive, each with an icon', () => {
    expect(CI_BADGE.FAILED.appearance).toBe('negative');
    expect(CI_BADGE.SUCCESS.appearance).toBe('positive');
    expect(CI_BADGE.RUNNING.appearance).toBe('info');
    expect(Object.values(CI_BADGE).every((badge) => badge.icon.startsWith('@tui.'))).toBe(true);
  });
});
