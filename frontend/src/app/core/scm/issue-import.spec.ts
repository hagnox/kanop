// SPDX-License-Identifier: AGPL-3.0-only
import { ForgeIssue, IssueImportResult } from '../../model/scm';
import { importAppearance, importCounts, shownLabels } from './issue-import';

const result = (status: IssueImportResult['status']): IssueImportResult => ({
  number: 1,
  status,
  story: null,
  code: null,
});

describe('issue import helpers', () => {
  it('counts the results and picks the toast colour', () => {
    const counts = importCounts([result('IMPORTED'), result('SKIPPED'), result('IMPORTED')]);
    expect(counts).toEqual({ IMPORTED: 2, SKIPPED: 1, FAILED: 0 });
    expect(importAppearance(counts)).toBe('positive');
    expect(importAppearance(importCounts([result('IMPORTED'), result('FAILED')]))).toBe('warning');
    expect(importAppearance(importCounts([result('FAILED')]))).toBe('negative');
  });

  it('shows three labels and counts the others', () => {
    const issue = { labels: ['a', 'b', 'c', 'd', 'e'] } as ForgeIssue;
    expect(shownLabels(issue)).toEqual({ shown: ['a', 'b', 'c'], more: 2 });
    expect(shownLabels({ labels: ['a'] } as ForgeIssue)).toEqual({ shown: ['a'], more: 0 });
  });
});
