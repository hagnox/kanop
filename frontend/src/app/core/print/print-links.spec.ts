// SPDX-License-Identifier: AGPL-3.0-only
import { backlogPrintLink, sprintPrintLink } from './print-links';

describe('print links', () => {
  it('points to the print page of a sprint and of the backlog', () => {
    expect(sprintPrintLink('KAN', 'S7')).toEqual([
      '/projects',
      'KAN',
      'planning',
      'sprints',
      'S7',
      'print',
    ]);
    expect(backlogPrintLink('KAN')).toEqual(['/projects', 'KAN', 'backlog', 'print']);
  });
});
