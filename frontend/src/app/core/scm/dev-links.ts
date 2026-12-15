// SPDX-License-Identifier: AGPL-3.0-only
import { CiStatus, DEV_LINK_KINDS, DevLink, DevLinkKind, DevLinkState } from '../../model/scm';

export interface DevLinkGroup {
  kind: DevLinkKind;
  links: DevLink[];
}

/** Repository order shared by the branch lists (Development tab, Create branches results). */
export function byRepositoryPath(
  a: { repositoryPath: string },
  b: { repositoryPath: string },
): number {
  return a.repositoryPath.localeCompare(b.repositoryPath);
}

/**
 * Non-empty groups in display order. Reviews and commits keep the server order (newest first);
 * branches are listed by repository, like the Create branches results.
 */
export function groupDevLinks(links: readonly DevLink[]): DevLinkGroup[] {
  return DEV_LINK_KINDS.map((kind) => {
    const ofKind = links.filter((link) => link.kind === kind);
    return { kind, links: kind === 'BRANCH' ? ofKind.sort(byRepositoryPath) : ofKind };
  }).filter((group) => group.links.length > 0);
}

/** Commits show the usual short hash; reviews and issues their number; branches their name. */
export function devLinkKey(link: DevLink): string {
  switch (link.kind) {
    case 'COMMIT':
      return link.externalKey.slice(0, 7);
    case 'REVIEW':
    case 'ISSUE':
      return `#${link.externalKey}`;
    default:
      return link.externalKey;
  }
}

/** The title shown next to the key, null when it would only repeat it (a branch's name). */
export function devLinkTitle(link: DevLink): string | null {
  const title = link.title?.trim() ?? '';
  return title === '' || title === link.externalKey || title === devLinkKey(link) ? null : title;
}

/** Only http(s) addresses become links (the server filters too; this keeps `javascript:` out). */
export function safeUrl(url: string | null): string | null {
  return url !== null && /^https?:\/\//i.test(url) ? url : null;
}

export const DEV_LINK_KIND_ICON: Record<DevLinkKind, string> = {
  ISSUE: '@tui.circle-dot',
  BRANCH: '@tui.git-branch',
  REVIEW: '@tui.git-pull-request',
  COMMIT: '@tui.git-commit-horizontal',
};

/** Badge of the CI result of a commit or review. */
export const CI_BADGE: Record<CiStatus, { appearance: string; icon: string }> = {
  FAILED: { appearance: 'negative', icon: '@tui.circle-x' },
  RUNNING: { appearance: 'info', icon: '@tui.loader' },
  PENDING: { appearance: 'neutral', icon: '@tui.clock' },
  CANCELLED: { appearance: 'neutral', icon: '@tui.circle-slash' },
  SUCCESS: { appearance: 'positive', icon: '@tui.circle-check' },
};

/** Badge of a review (OPEN / MERGED / CLOSED) or of a deleted branch; null for the others. */
export function devLinkBadge(
  link: Pick<DevLink, 'kind' | 'state'>,
): { appearance: string; icon: string } | null {
  const badges: Partial<Record<DevLinkState, { appearance: string; icon: string }>> = {
    OPEN: { appearance: 'info', icon: '@tui.git-pull-request' },
    MERGED: { appearance: 'positive', icon: '@tui.git-merge' },
    CLOSED: { appearance: 'negative', icon: '@tui.git-pull-request-closed' },
    DELETED: { appearance: 'neutral', icon: '@tui.trash' },
  };
  return link.kind === 'COMMIT' || link.kind === 'ISSUE' ? null : (badges[link.state] ?? null);
}
