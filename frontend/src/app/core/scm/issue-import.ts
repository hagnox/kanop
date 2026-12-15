// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { ForgeIssue, IssueImportResult, IssueImportStatus } from '../../model/scm';
import { errorMessage } from '../api-error';
import { pluralKey } from '../i18n/plural';

export type ImportCounts = Record<IssueImportStatus, number>;

/** Summary order of the import toast. */
export const IMPORT_STATUS_ORDER: readonly IssueImportStatus[] = ['IMPORTED', 'SKIPPED', 'FAILED'];

export function importCounts(results: readonly IssueImportResult[]): ImportCounts {
  const counts: ImportCounts = { IMPORTED: 0, SKIPPED: 0, FAILED: 0 };
  for (const result of results) {
    counts[result.status]++;
  }
  return counts;
}

/** Toast colour of an import: positive without failure, warning when some failed, else negative. */
export function importAppearance(counts: ImportCounts): 'positive' | 'warning' | 'negative' {
  if (counts.FAILED === 0) {
    return 'positive';
  }
  return counts.IMPORTED + counts.SKIPPED > 0 ? 'warning' : 'negative';
}

/** Labels shown on an issue row; the others are counted. */
export const SHOWN_LABELS = 3;

export function shownLabels(issue: ForgeIssue): { shown: string[]; more: number } {
  return {
    shown: issue.labels.slice(0, SHOWN_LABELS),
    more: Math.max(0, issue.labels.length - SHOWN_LABELS),
  };
}

/**
 * Toast of an import: "2 stories created, 1 already imported" as the label, then one line per failed
 * issue with its translated reason.
 */
export function importSummary(
  transloco: TranslocoService,
  results: readonly IssueImportResult[],
): { label: string; text: string; appearance: 'positive' | 'warning' | 'negative' } {
  const counts = importCounts(results);
  const label = IMPORT_STATUS_ORDER.filter((status) => counts[status] > 0)
    .map((status) =>
      transloco.translate(pluralKey(transloco, `backlog.import.count.${status}`, counts[status]), {
        count: counts[status],
      }),
    )
    .join(', ');
  const text = results
    .filter((result) => result.status === 'FAILED')
    .map((result) =>
      transloco.translate('backlog.import.failure', {
        number: result.number,
        reason: errorMessage(transloco, result.code ?? 'UNKNOWN'),
      }),
    )
    .join(' ');
  return {
    label,
    text: text || transloco.translate('backlog.import.done'),
    appearance: importAppearance(counts),
  };
}
