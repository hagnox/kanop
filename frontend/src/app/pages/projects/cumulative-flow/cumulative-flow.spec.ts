// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { flowPoint } from '../../../core/reports/testing';
import { CumulativeFlow } from './cumulative-flow';

describe('CumulativeFlow', () => {
  let fixture: ComponentFixture<CumulativeFlow>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        CumulativeFlow,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(CumulativeFlow);
    fixture.componentRef.setInput('testid', 'flow');
  });

  async function showData(): Promise<void> {
    query('flow-toggle')?.click();
    await fixture.whenStable();
  }

  it('piles the states of each point, done at the bottom, in the state colours', async () => {
    fixture.componentRef.setInput('points', [
      flowPoint({ kind: 'START', done: 0, inProgress: 3 }),
      flowPoint({ done: 4, inProgress: 1 }),
    ]);
    await fixture.whenStable();

    expect(query('flow-bars')).toBeTruthy();
    expect(query('flow-scope')?.textContent).toContain('reports.cumulativeFlow.scope');
    const legend = Array.from(
      query('flow-legend')?.querySelectorAll('[data-testid^="flow-legend-"]') ?? [],
    ).map((item) => item.getAttribute('data-testid'));
    expect(legend).toEqual([
      'flow-legend-suggested',
      'flow-legend-accepted',
      'flow-legend-estimated',
      'flow-legend-planned',
      'flow-legend-inProgress',
      'flow-legend-done',
    ]);
    const dot = query('flow-legend-done')?.querySelector<HTMLElement>('.dot');
    expect(dot?.style.color).toBe('var(--kn-state-DONE)');

    await showData();
    expect(query('flow-row-0')?.textContent).toContain('reports.cumulativeFlow.start');
    expect(query('flow-row-1')?.textContent).toContain('planning.sprints.title');
    expect(query('flow-cell-1-done')?.textContent?.trim()).toBe('4');
    expect(query('flow-cell-0-inProgress')?.textContent?.trim()).toBe('3');
  });

  it('marks the sprint in progress and names the release when there are several', async () => {
    fixture.componentRef.setInput('points', [
      flowPoint({ kind: 'START' }),
      flowPoint({ kind: 'LIVE', sprintId: 30, sprintNumber: 3, releaseId: 4, releaseName: '2.0' }),
    ]);
    await fixture.whenStable();
    await showData();
    expect(query('flow-row-0')?.textContent).toContain('(1.0)');
    expect(query('flow-row-1')?.textContent).toContain('reports.cumulativeFlow.live');
    expect(query('flow-row-1')?.textContent).toContain('(2.0)');
  });

  it('gives the chart short sprint labels for narrow screens', async () => {
    fixture.componentRef.setInput('points', [
      flowPoint({ kind: 'START' }),
      flowPoint({ kind: 'CLOSE', sprintNumber: 1 }),
      flowPoint({ kind: 'LIVE', sprintId: 22, sprintNumber: 2 }),
    ]);
    await fixture.whenStable();
    const chart = (fixture.componentInstance as unknown as { shortCategories(): string[] })
      .shortCategories;
    expect(chart()).toEqual([
      'reports.cumulativeFlow.start',
      'reports.shortSprint',
      'reports.shortInProgress',
    ]);
  });

  it('explains that the chart starts with the first sprint', async () => {
    fixture.componentRef.setInput('points', []);
    await fixture.whenStable();
    expect(query('flow-empty')?.textContent).toContain('reports.cumulativeFlow.empty');
    expect(query('flow-bars')).toBeNull();
    expect(query('flow-scope')).toBeNull();
  });
});
