// SPDX-License-Identifier: AGPL-3.0-only
import { TuiDay } from '@taiga-ui/cdk';
import { KanbanMetrics } from '../../model/report';
import { kanbanSeries, lastWeeks, rangeOf, rangePresets, weekStart } from './kanban-metrics';

const metrics: KanbanMetrics = {
  from: '2030-01-07',
  to: '2030-01-20',
  throughput: 3,
  cycleTimeMedian: 2,
  cycleTimeP85: 7,
  weeks: [
    { weekStart: '2030-01-07', throughput: 2, cycleTimeMedian: 2, cycleTimeP85: 4.5 },
    { weekStart: '2030-01-14', throughput: 1, cycleTimeMedian: null, cycleTimeP85: null },
  ],
  stories: [],
};

describe('kanban metrics helpers', () => {
  it('starts weeks on Monday', () => {
    expect(weekStart(TuiDay.jsonParse('2030-01-20')).toJSON()).toBe('2030-01-14');
    expect(weekStart(TuiDay.jsonParse('2030-01-14')).toJSON()).toBe('2030-01-14');
  });

  it('builds the last weeks up to today, as the server default', () => {
    const range = lastWeeks(TuiDay.jsonParse('2030-01-20'), 12);
    expect(range.from.toJSON()).toBe('2029-10-29');
    expect(range.to.toJSON()).toBe('2030-01-20');
  });

  it('offers 4, 12, 26 and 52 weeks', () => {
    const presets = rangePresets(TuiDay.jsonParse('2030-01-16'), (weeks) => `${weeks} w`);
    expect(presets.map(String)).toEqual(['4 w', '12 w', '26 w', '52 w']);
    expect(presets[0]?.range.from.toJSON()).toBe('2029-12-24');
  });

  it('reads the range of the answer', () => {
    const range = rangeOf(metrics);
    expect([range.from.toJSON(), range.to.toJSON()]).toEqual(['2030-01-07', '2030-01-20']);
  });

  it('charts throughput as one series and cycle time as median and dashed 85th percentile', () => {
    const label = (key: string) => key.toUpperCase();
    expect(kanbanSeries(metrics, 'throughput', label)).toEqual([
      { id: 'throughput', label: 'THROUGHPUT', values: [2, 1] },
    ]);
    expect(kanbanSeries(metrics, 'cycleTime', label)).toEqual([
      { id: 'median', label: 'MEDIAN', values: [2, null] },
      { id: 'p85', label: 'P85', values: [4.5, null], dashed: true },
    ]);
  });
});
