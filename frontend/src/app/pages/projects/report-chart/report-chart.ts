// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAxes, TuiBarChart, TuiLineChart, type TuiLineHandler } from '@taiga-ui/addon-charts';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiButton, TuiHint, type TuiHintDirection, type TuiPoint } from '@taiga-ui/core';
import { TuiFade } from '@taiga-ui/kit';
import {
  ChartSeries,
  chartMax,
  chartXLabels,
  chartYLabels,
  tickStep,
  toPoints,
} from '../../../core/reports/report-chart';
import { injectNumberFormat } from '../../../core/i18n/number-format';

interface LineView {
  id: string;
  color: string;
  dashed: boolean;
  points: TuiPoint[];
}

interface HintLine {
  id: string;
  label: string;
  text: string;
  color: string;
  dashed: boolean;
}

interface HintColumn {
  index: number;
  id: string;
  start: number;
  size: number;
  /** Where the hint is anchored inside the column, in % of it: the bars or the point. */
  anchorStart: number;
  anchorSize: number;
  /** Lines only: the highest point shown, in % from the top of the plot; null spans the plot. */
  anchorTop: number | null;
  direction: TuiHintDirection[];
  label: string;
}

let nextId = 0;

/** Rough width of one axis label character, to tell when the labels no longer fit side by side. */
const LABEL_CHAR_PX = 7;

/** Rough width of a legend entry with its eye icon, and of the "Show data" button. */
const LEGEND_ENTRY_PX = 135;
const DATA_TOGGLE_PX = 140;

const paletteVariable = (index: number) =>
  `--tui-chart-categorical-${index.toString().padStart(2, '0')}`;

@Component({
  imports: [
    TranslocoPipe,
    TuiAxes,
    TuiBarChart,
    TuiButton,
    TuiFade,
    TuiLineChart,
    TuiHint,
    TuiTable,
  ],
  selector: 'kn-report-chart',
  styleUrl: './report-chart.scss',
  templateUrl: './report-chart.html',
})
export class ReportChart {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private readonly numberFormat = injectNumberFormat();

  readonly kind = input<'line' | 'bar'>('line');
  readonly categories = input.required<readonly string[]>();
  /** Axis labels used instead of the categories when those do not fit, such as "S3" for "Sprint 3". */
  readonly shortCategories = input<readonly string[] | null>(null);
  readonly series = input.required<readonly ChartSeries[]>();
  readonly caption = input('');
  readonly axisName = input('');
  readonly categoryName = input('');
  readonly unit = input('');
  readonly integer = input(false);
  /** Bars only: the series of a category piled in one bar, the first at the bottom. */
  readonly stacked = input(false);
  readonly testid = input.required<string>();

  protected readonly tableId = `kn-report-table-${nextId++}`;
  protected readonly showData = signal(false);
  protected readonly hidden = signal<ReadonlySet<string>>(new Set());
  private readonly hostWidth = signal(0);

  private readonly shown = computed(() =>
    this.series().filter((item) => !this.hidden().has(item.id)),
  );
  protected readonly max = computed(() =>
    chartMax(this.stacked() ? [this.totals()] : this.shown(), this.integer()),
  );
  private readonly totals = computed<ChartSeries>(() => ({
    id: 'total',
    label: '',
    values: this.categories().map((_, index) =>
      this.shown().reduce((sum, item) => sum + (item.values[index] ?? 0), 0),
    ),
  }));
  /**
   * Taiga bars take their colours from the palette variables, by series position. Stacked
   * segments get a thin line of the page background on top, so two neighbours of close colours
   * (estimated and accepted) still read as two segments.
   */
  protected readonly palette = computed(() =>
    Object.fromEntries(
      this.series()
        .filter((item) => item.color !== undefined)
        .map((item) => [
          paletteVariable(this.series().indexOf(item)),
          this.stacked()
            ? `linear-gradient(var(--tui-background-base) 0 2px, ${item.color} 2px)`
            : item.color,
        ]),
    ),
  );
  protected readonly yLabels = computed(() =>
    chartYLabels(this.max(), (value) => this.numberFormat().format(value)),
  );
  /** Taiga draws horizontalLines - 1 inner lines, so one more than the label intervals. */
  protected readonly horizontalLines = computed(() => this.yLabels().length);
  /**
   * When the legend would not fit beside "Show data" (six states of the cumulative flow in the
   * release dialog, any chart on a phone), its entries drop their eye icon, the struck-through
   * name already tells a hidden series, and "Show data" keeps its icon only.
   */
  protected readonly compact = computed(() => {
    const width = this.hostWidth();
    return width > 0 && width < this.series().length * LEGEND_ENTRY_PX + DATA_TOGGLE_PX;
  });
  private readonly crowded = computed(() => {
    const width = this.hostWidth();
    const categories = this.categories();
    const longest = Math.max(0, ...categories.map((label) => label.length));
    return width > 0 && width / Math.max(categories.length, 1) < longest * LABEL_CHAR_PX;
  });
  protected readonly xLabels = computed(() =>
    chartXLabels(
      (this.crowded() ? this.shortCategories() : null) ?? this.categories(),
      this.kind() === 'bar',
    ),
  );
  protected readonly width = computed(() => Math.max(this.categories().length - 1, 1));
  protected readonly verticalLines = computed(() =>
    this.kind() === 'bar' ? this.categories().length + 1 : this.width() + 1,
  );
  protected readonly verticalLinesHandler = computed<TuiLineHandler>(() => {
    if (this.kind() === 'bar') {
      return (index) => (index === 0 ? 'solid' : 'none');
    }
    const step = tickStep(this.categories().length);
    return (index) => (index % step === 0 ? 'dashed' : 'none');
  });
  protected readonly lines = computed<LineView[]>(() =>
    this.series()
      .map((item, index) => ({
        id: item.id,
        color: this.color(index),
        dashed: item.dashed ?? false,
        points: toPoints(item.values),
      }))
      .filter((line) => !this.hidden().has(line.id)),
  );
  /**
   * Transparent columns, one per category, carry the hint: Taiga pairs multi-line hints by array
   * index, which breaks with series of different lengths, and bars have no focusable hint. The
   * column is the hint's anchor, so a hint opening beside it never covers the hovered category,
   * and stays inside the plot: above it, it covered the tabs, the legend and "Show data". Hints
   * open towards the centre of the chart (end for the left half, start for the right one).
   * Bars fill their category; line points sit on the ticks, so their columns are centred there.
   * The hint is anchored on what the column shows, not its edge (a wide screen left it far from
   * the data): the middle half where Taiga draws a bar set, or the point of a line.
   */
  protected readonly columns = computed<HintColumn[]>(() => {
    const count = this.categories().length;
    const bar = this.kind() === 'bar';
    const span = bar ? Math.max(count, 1) : Math.max(count - 1, 1);
    return this.categories().map((category, index) => {
      const from = bar ? index : Math.max(index - 0.5, 0);
      const to = bar ? index + 1 : Math.min(index + 0.5, span);
      const end = count === 1 ? span : to;
      return {
        index,
        id: `${this.tableId}-column-${index}`,
        start: (from / span) * 100,
        size: ((end - from) / span) * 100,
        anchorStart: bar ? 25 : ((index - from) / (end - from)) * 100,
        anchorSize: bar ? 50 : 0,
        anchorTop: bar ? null : this.topPoint(index),
        direction: index < count / 2 ? ['end', 'start'] : ['start', 'end'],
        label: [
          category,
          ...this.hintLines(index).map((line) => `${line.label}: ${line.text}`),
        ].join(', '),
      };
    });
  });
  protected readonly legend = computed(() => {
    const items = this.series().map((item, position) => ({ item, position }));
    return this.stacked() ? items.reverse() : items;
  });
  protected readonly bars = computed(() =>
    this.series().map((item) =>
      item.values.map((value) => (this.hidden().has(item.id) ? 0 : (value ?? 0))),
    ),
  );
  protected readonly tableColumns = computed(() => [
    'category',
    ...this.series().map((item) => item.id),
  ]);
  protected readonly rows = computed(() =>
    this.categories().map((category, index) => ({
      index,
      category,
      cells: this.series().map((item) => ({
        id: item.id,
        text: this.valueText(item.values[index] ?? null),
      })),
    })),
  );
  protected readonly summary = computed(() => {
    this.translation();
    return this.transloco.translate('reports.chartSummary', {
      chart: this.caption(),
      series: this.series()
        .map((item) => item.label)
        .join(', '),
      count: this.categories().length,
    });
  });

  protected hintTitle(index: number): string {
    return this.categories()[index] ?? '';
  }

  /** The shown series, top of the pile first for stacked bars, which leave out their zeros. */
  protected hintLines(index: number): HintLine[] {
    const lines = this.series()
      .map((item, position) => ({ item, position }))
      .filter(({ item }) => !this.hidden().has(item.id))
      .filter(({ item }) => !this.stacked() || (item.values[index] ?? 0) !== 0)
      .map(({ item, position }) => ({
        id: item.id,
        label: item.label,
        text: this.valueText(item.values[index] ?? null),
        color: this.color(position),
        dashed: item.dashed ?? false,
      }));
    return this.stacked() ? lines.reverse() : lines;
  }

  /**
   * A keyboard-focused day keeps its hint open (tuiHintDescribe): pointing at another one would
   * show two hints at once, so the focus leaves the first.
   */
  protected pointAt(column: HTMLElement): void {
    const focused = this.host.ownerDocument.activeElement;
    if (
      focused instanceof HTMLElement &&
      focused !== column &&
      focused.classList.contains('column') &&
      this.host.contains(focused)
    ) {
      focused.blur();
    }
  }

  private topPoint(index: number): number | null {
    const values = this.shown()
      .map((item) => item.values[index])
      .filter((value): value is number => value !== null && value !== undefined);
    return values.length === 0 ? null : (1 - Math.max(...values) / this.max()) * 100;
  }

  /**
   * The hint is drawn on the first palette colour (Taiga's accent) and redefines it inside, so a
   * swatch given as a variable is resolved here, where it has the chart's value.
   */
  protected resolvedColor(color: string): string {
    const name = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
    const value = name ? getComputedStyle(this.host).getPropertyValue(name).trim() : '';
    return value || color;
  }

  constructor() {
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.hostWidth.set(this.host.clientWidth));
      afterNextRender(() => observer.observe(this.host));
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  protected color(index: number): string {
    return this.series()[index]?.color ?? `var(${paletteVariable(index)})`;
  }

  protected isHidden(id: string): boolean {
    return this.hidden().has(id);
  }

  protected toggle(id: string): void {
    this.hidden.update((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < this.series().length - 1) {
        next.add(id);
      }
      return next;
    });
  }

  private valueText(value: number | null): string {
    if (value === null) {
      return '—';
    }
    const text = this.numberFormat().format(value);
    return this.unit() ? `${text} ${this.unit()}` : text;
  }
}
