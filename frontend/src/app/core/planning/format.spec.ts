// SPDX-License-Identifier: AGPL-3.0-only
import { formatDate, formatRange } from './format';

describe('planning format', () => {
  it('formats an ISO date in the given language', () => {
    expect(formatDate('2026-03-05', 'en')).toContain('2026');
    expect(formatDate('2026-03-05', 'fr')).toContain('mars');
  });

  it('joins a range', () => {
    expect(formatRange('2026-03-05', '2026-03-19', 'en')).toContain(' - ');
  });
});
