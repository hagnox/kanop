// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { release, sprint } from '../../../core/backlog/testing';
import { PlanningTimeline, span } from './planning-timeline';

describe('PlanningTimeline', () => {
  it('places date ranges in percent of the whole range, end day included', () => {
    const from = Date.parse('2030-01-01');
    const total = 10 * 86_400_000;
    expect(span('2030-01-01', '2030-01-05', from, total)).toEqual({ left: 0, width: 50 });
  });

  it('draws the releases with numbered sprints and selects a release on click', async () => {
    await TestBed.configureTestingModule({
      imports: [
        PlanningTimeline,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(PlanningTimeline);
    const first = release({
      id: 1,
      orderNumber: 1,
      startDate: '2030-01-01',
      endDate: '2030-01-31',
    });
    const second = release({
      id: 2,
      orderNumber: 2,
      startDate: '2030-02-01',
      endDate: '2030-03-02',
    });
    fixture.componentRef.setInput('releases', [second, first]);
    fixture.componentRef.setInput('sprints', [
      sprint({
        id: 21,
        releaseId: 1,
        orderNumber: 1,
        startDate: '2030-01-01',
        endDate: '2030-01-14',
      }),
      sprint({
        id: 22,
        releaseId: 2,
        orderNumber: 1,
        number: 2,
        startDate: '2030-02-01',
        endDate: '2030-02-14',
      }),
    ]);
    fixture.componentRef.setInput('selectedId', 2);
    fixture.componentRef.setInput('now', Date.parse('2030-02-10'));
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const el = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    expect(el('kn-planning-timeline-sprint-21').textContent?.trim()).toBe('1');
    expect(el('kn-planning-timeline-sprint-22').textContent?.trim()).toBe('2');
    expect(el('kn-planning-timeline-release-2').getAttribute('aria-pressed')).toBe('true');
    expect(el('kn-planning-timeline-today')).toBeTruthy();
    const selected: number[] = [];
    fixture.componentInstance.select.subscribe((item) => selected.push(item.id));
    el('kn-planning-timeline-release-1').click();
    expect(selected).toEqual([1]);
  });
});
