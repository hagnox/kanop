// SPDX-License-Identifier: AGPL-3.0-only
import { CumulativeFlowPoint } from '../../model/report';

/** A cumulative flow point of sprint 1 of release 2, two stories in each state. */
export function flowPoint(overrides: Partial<CumulativeFlowPoint> = {}): CumulativeFlowPoint {
  return {
    kind: 'CLOSE',
    sprintId: 21,
    sprintNumber: 1,
    releaseId: 2,
    releaseName: '1.0',
    takenAt: '2026-01-14T17:00:00Z',
    suggested: 2,
    accepted: 2,
    estimated: 2,
    planned: 2,
    inProgress: 2,
    done: 2,
    ...overrides,
  };
}
