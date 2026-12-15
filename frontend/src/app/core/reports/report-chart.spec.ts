// SPDX-License-Identifier: AGPL-3.0-only
import {
  chartMax,
  chartXLabels,
  chartYLabels,
  formatDay,
  hasValues,
  tickStep,
  toPoints,
} from './report-chart';

describe('report chart helpers', () => {
  it('rounds the Y axis top so that its quarters are round', () => {
    expect(chartMax([{ id: 'a', label: 'A', values: [3, null] }])).toBe(4);
    expect(chartMax([{ id: 'a', label: 'A', values: [37] }])).toBe(40);
    expect(chartMax([{ id: 'a', label: 'A', values: [120] }])).toBe(120);
    expect(chartMax([{ id: 'a', label: 'A', values: [121] }])).toBe(160);
    expect(chartMax([{ id: 'a', label: 'A', values: [null] }])).toBe(4);
  });

  it('labels the Y axis from 0 to the top', () => {
    expect(chartYLabels(40, String)).toEqual(['0', '10', '20', '30', '40']);
  });

  it('keeps at most about eight axis labels', () => {
    expect([1, 8, 9, 14, 15, 22, 31].map(tickStep)).toEqual([1, 1, 2, 2, 2, 3, 5]);
  });

  it('keeps whole steps for counts', () => {
    expect(chartMax([{ id: 'a', label: 'A', values: [5] }], true)).toBe(8);
    expect(chartMax([{ id: 'a', label: 'A', values: [5] }])).toBe(6);
  });

  it('thins line labels and keeps one label per bar', () => {
    const days = Array.from({ length: 12 }, (_, i) => `d${i}`);
    expect(tickStep(12)).toBe(2);
    const labels = chartXLabels(days, false);
    expect(labels).toHaveLength(12);
    expect(labels[0]).toBe('d0');
    expect(labels[1]).toBe('');
    expect(labels[2]).toBe('d2');
    expect(chartXLabels(['S1', 'S2'], true)).toEqual(['S1', 'S2']);
    expect(chartXLabels(['d0'], false)).toEqual(['d0', '']);
  });

  it('turns values into points and skips missing days', () => {
    expect(toPoints([5, null, 3])).toEqual([
      [0, 5],
      [2, 3],
    ]);
    expect(hasValues([{ id: 'a', label: 'A', values: [null] }])).toBe(false);
    expect(hasValues([{ id: 'a', label: 'A', values: [null, 0] }])).toBe(true);
  });

  it('formats a day without the year', () => {
    expect(formatDay('2026-01-05', 'en')).toBe('Jan 5');
    expect(formatDay('2026-01-05', 'fr')).toBe('5 janv.');
  });
});
