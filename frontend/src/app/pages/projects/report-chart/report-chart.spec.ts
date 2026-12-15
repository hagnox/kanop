// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { By } from '@angular/platform-browser';
import { TuiHintDirective, provideTaiga } from '@taiga-ui/core';
import { ChartSeries } from '../../../core/reports/report-chart';
import { ReportChart } from './report-chart';

const series: ChartSeries[] = [
  { id: 'remaining', label: 'Remaining', values: [10, 6, null] },
  { id: 'ideal', label: 'Ideal', values: [10, 5, 0], dashed: true },
];

describe('ReportChart', () => {
  let fixture: ComponentFixture<ReportChart>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(kind: 'line' | 'bar', data: ChartSeries[] = series) {
    await TestBed.configureTestingModule({
      imports: [
        ReportChart,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportChart);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('categories', ['Jan 1', 'Jan 2', 'Jan 3']);
    fixture.componentRef.setInput('series', data);
    fixture.componentRef.setInput('caption', 'Remaining time');
    fixture.componentRef.setInput('categoryName', 'Day');
    fixture.componentRef.setInput('unit', 'h');
    fixture.componentRef.setInput('testid', 'kn-report-test');
    await fixture.whenStable();
  }

  it('draws one line per series with a legend', async () => {
    await render('line');
    expect(query('kn-report-test-legend-remaining')?.textContent).toContain('Remaining');
    expect(query('kn-report-test-legend-ideal')).toBeTruthy();
    expect(query('kn-report-test-series-remaining')?.getAttribute('data-points')).toBe('2');
    expect(query('kn-report-test-series-ideal')?.getAttribute('data-points')).toBe('3');
    expect(query('kn-report-test-series-ideal')?.classList).toContain('dashed');
    expect(query('kn-report-test-chart')?.getAttribute('role')).toBe('img');
    expect(query('kn-report-test-chart')?.getAttribute('aria-label')).toBe('reports.chartSummary');
    expect(query('kn-report-test-legend-ideal')?.getAttribute('aria-pressed')).toBe('true');
    const anchors = (fixture.nativeElement as HTMLElement).querySelectorAll('[tabindex="0"]');
    expect(anchors.length).toBe(3);
  });

  it('hides a series from the legend but never the last visible one', async () => {
    await render('line');
    query('kn-report-test-legend-ideal')?.click();
    await fixture.whenStable();
    expect(query('kn-report-test-series-ideal')).toBeNull();
    expect(query('kn-report-test-legend-ideal')?.getAttribute('aria-pressed')).toBe('false');
    expect(query('kn-report-test-legend-ideal')?.classList).toContain('off');
    query('kn-report-test-legend-remaining')?.click();
    await fixture.whenStable();
    expect(query('kn-report-test-series-remaining')).toBeTruthy();
    query('kn-report-test-legend-ideal')?.click();
    await fixture.whenStable();
    expect(query('kn-report-test-series-ideal')).toBeTruthy();
  });

  it('shows the data table on demand', async () => {
    await render('line');
    const controls = query('kn-report-test-legend')?.parentElement;
    expect(controls?.querySelector('[data-testid="kn-report-test-toggle"]')).toBeTruthy();
    const toggle = query('kn-report-test-toggle');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(query('kn-report-test-table')).toBeNull();
    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle?.textContent).toContain('reports.hideData');
    expect(query('kn-report-test-table')?.id).toBe(toggle?.getAttribute('aria-controls'));
    expect(query('kn-report-test-row-0')?.textContent).toContain('Jan 1');
    expect(query('kn-report-test-cell-1-remaining')?.textContent?.trim()).toBe('6 h');
    expect(query('kn-report-test-cell-2-remaining')?.textContent?.trim()).toBe('—');
    expect(query('kn-report-test-cell-2-ideal')?.textContent?.trim()).toBe('0 h');
  });

  it('draws bars for a bar chart', async () => {
    await render('bar');
    expect(query('kn-report-test-bars')).toBeTruthy();
    expect(query('kn-report-test-chart')?.getAttribute('role')).toBe('img');
    const focusable = (fixture.nativeElement as HTMLElement).querySelectorAll('[tabindex="0"]');
    expect(focusable.length).toBe(0);
    expect(query('kn-report-test-series-remaining')).toBeNull();
  });

  it('piles stacked bars up to their total, in the colours the series bring', async () => {
    await render('bar', [
      { id: 'done', label: 'Done', values: [10, 6, 0], color: 'var(--kn-state-DONE)' },
      { id: 'todo', label: 'To do', values: [10, 5, 0] },
    ]);
    fixture.componentRef.setInput('stacked', true);
    await fixture.whenStable();
    const axes = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('tui-axes');
    expect(axes?.style.getPropertyValue('--tui-chart-categorical-00')).toBe(
      'linear-gradient(var(--tui-background-base) 0 2px, var(--kn-state-DONE) 2px)',
    );
    expect(axes?.style.getPropertyValue('--tui-chart-categorical-01')).toBe('');
    expect(axes?.textContent).toContain('20');
    const dot = query('kn-report-test-legend-done')?.querySelector<HTMLElement>('.dot');
    expect(dot?.style.color).toBe('var(--kn-state-DONE)');
  });

  it('rescales the y axis to the series left shown', async () => {
    await render('bar', [
      { id: 'done', label: 'Done', values: [10, 6, 0] },
      { id: 'todo', label: 'To do', values: [30, 5, 0] },
    ]);
    fixture.componentRef.setInput('stacked', true);
    await fixture.whenStable();
    const axes = () => (fixture.nativeElement as HTMLElement).querySelector('tui-axes');
    expect(axes()?.textContent).toContain('40');
    query('kn-report-test-legend-todo')?.click();
    await fixture.whenStable();
    expect(axes()?.textContent).not.toContain('40');
    expect(axes()?.textContent).toContain('7.5');
  });

  it('lists the hint top of the pile first, without the empty segments', async () => {
    await render('bar', [
      { id: 'done', label: 'Done', values: [10, 6, 0], color: 'var(--kn-state-DONE)' },
      { id: 'planned', label: 'Planned', values: [0, 5, 0], color: 'var(--kn-state-PLANNED)' },
      { id: 'todo', label: 'To do', values: [4, 5, 0], color: 'var(--kn-state-TODO)' },
    ]);
    fixture.componentRef.setInput('stacked', true);
    await fixture.whenStable();
    const chart = fixture.componentInstance as unknown as {
      hintTitle(index: number): string;
      hintLines(index: number): { label: string; text: string; color: string }[];
    };
    expect(chart.hintTitle(0)).toBe('Jan 1');
    expect(chart.hintLines(0)).toEqual([
      expect.objectContaining({ label: 'To do', text: '4 h', color: 'var(--kn-state-TODO)' }),
      expect.objectContaining({ label: 'Done', text: '10 h', color: 'var(--kn-state-DONE)' }),
    ]);
  });

  it('lists the legend of stacked bars in the order of the hint', async () => {
    await render('bar', [
      { id: 'done', label: 'Done', values: [10, 6, 0], color: 'var(--kn-state-DONE)' },
      { id: 'todo', label: 'To do', values: [4, 5, 0], color: 'var(--kn-state-TODO)' },
    ]);
    const legend = () =>
      Array.from(
        query('kn-report-test-legend')?.querySelectorAll<HTMLElement>('[data-testid]') ?? [],
      ).map((item) => item.dataset['testid']);
    expect(legend()).toEqual(['kn-report-test-legend-done', 'kn-report-test-legend-todo']);
    fixture.componentRef.setInput('stacked', true);
    await fixture.whenStable();
    expect(legend()).toEqual(['kn-report-test-legend-todo', 'kn-report-test-legend-done']);
    const dot = query('kn-report-test-legend-done')?.querySelector<HTMLElement>('.dot');
    expect(dot?.style.color).toBe('var(--kn-state-DONE)');
  });

  it('anchors each hint on its whole category and opens it towards the centre', async () => {
    await render('bar');
    fixture.componentRef.setInput('categories', ['S1', 'S2', 'S3', 'S4']);
    await fixture.whenStable();
    const column = (index: number) => query(`kn-report-test-column-${index}`);
    expect(column(1)?.style.insetInlineStart).toBe('25%');
    expect(column(1)?.style.inlineSize).toBe('25%');
    const chart = fixture.componentInstance as unknown as {
      columns(): { direction: string[] }[];
    };
    expect(chart.columns().map((item) => item.direction[0])).toEqual([
      'end',
      'end',
      'start',
      'start',
    ]);
    expect(column(0)?.getAttribute('tabindex')).toBeNull();
  });

  it('lets the keyboard reach each day of a line chart, named with its values', async () => {
    await render('line');
    const column = (index: number) => query(`kn-report-test-column-${index}`);
    expect(column(0)?.style.insetInlineStart).toBe('0%');
    expect(column(0)?.style.inlineSize).toBe('25%');
    expect(column(1)?.style.insetInlineStart).toBe('25%');
    expect(column(1)?.style.inlineSize).toBe('50%');
    expect(column(1)?.getAttribute('tabindex')).toBe('0');
    expect(column(1)?.getAttribute('aria-label')).toBe('Jan 2, Remaining: 6 h, Ideal: 5 h');
  });

  it('keeps every series and its zeros in the hint of grouped bars', async () => {
    await render('bar', [
      { id: 'capacity', label: 'Capacity', values: [0, 6, 0] },
      { id: 'velocity', label: 'Velocity', values: [3, 5, 0] },
    ]);
    const chart = fixture.componentInstance as unknown as {
      hintLines(index: number): { label: string; text: string }[];
    };
    expect(chart.hintLines(0).map((line) => `${line.label}: ${line.text}`)).toEqual([
      'Capacity: 0 h',
      'Velocity: 3 h',
    ]);
  });

  it('shortens the legend and Show data when the legend would not fit', async () => {
    await render('line');
    const chart = fixture.componentInstance as unknown as {
      hostWidth: { set(width: number): void };
    };
    const label = () => query('kn-report-test-toggle')?.querySelector('.data-label');
    chart.hostWidth.set(1000);
    await fixture.whenStable();
    expect(label()?.classList).not.toContain('kn-visually-hidden');
    chart.hostWidth.set(380);
    await fixture.whenStable();
    expect(label()?.classList).toContain('kn-visually-hidden');
    expect(label()?.textContent).toContain('reports.showData');
    const hint = fixture.debugElement
      .query(By.css('[data-testid="kn-report-test-toggle"]'))
      .injector.get(TuiHintDirective);
    expect(hint.content()).toBe('reports.showData');
  });

  it('switches to the short labels when the long ones do not fit side by side', async () => {
    await render('bar');
    fixture.componentRef.setInput('categories', ['Sprint 1', 'Sprint 2 (in progress)', 'Start']);
    fixture.componentRef.setInput('shortCategories', ['S1', 'S2*', 'Start']);
    const chart = fixture.componentInstance as unknown as {
      hostWidth: { set(width: number): void };
    };
    const axes = () => (fixture.nativeElement as HTMLElement).querySelector('tui-axes');
    chart.hostWidth.set(1000);
    await fixture.whenStable();
    expect(axes()?.textContent).toContain('Sprint 2 (in progress)');
    chart.hostWidth.set(300);
    await fixture.whenStable();
    expect(axes()?.textContent).toContain('S2*');
    expect(axes()?.textContent).not.toContain('Sprint 2');
  });

  it('aligns the numbers of the data table to the end', async () => {
    await render('line');
    query('kn-report-test-toggle')?.click();
    await fixture.whenStable();
    expect(query('kn-report-test-cell-1-remaining')?.classList).toContain('number');
  });
});
