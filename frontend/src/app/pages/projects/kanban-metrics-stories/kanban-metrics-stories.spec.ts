// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { KanbanMetricsStories } from './kanban-metrics-stories';

describe('KanbanMetricsStories', () => {
  let fixture: ComponentFixture<KanbanMetricsStories>;
  const query = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        KanbanMetricsStories,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(KanbanMetricsStories);
    fixture.componentRef.setInput('pkey', 'KAN');
    fixture.componentRef.setInput('stories', [
      {
        storyId: 11,
        uid: 3,
        name: 'A story name long enough to be cut with its hint',
        inProgressAt: '2030-01-07T09:00:00Z',
        doneAt: '2030-01-09T09:00:00Z',
        cycleTime: 1.5,
      },
      {
        storyId: 12,
        uid: 4,
        name: 'Straight to done',
        inProgressAt: null,
        doneAt: '2030-01-11T21:00:00Z',
        cycleTime: null,
      },
    ]);
    await fixture.whenStable();
  });

  it('lists each story with its key, its link to the details, its dates and cycle time', () => {
    const row = query('kn-kanban-metrics-story-3');
    expect(row?.textContent).toContain('KAN-3');
    expect(row?.textContent).toContain('1/9/30');
    expect(query('kn-kanban-metrics-story-link-3')?.getAttribute('href')).toBe(
      '/projects/KAN/backlog?story=11',
    );
    expect(query('kn-kanban-metrics-story-cycle-3')?.textContent).toContain(
      'kanbanMetrics.daysOther',
    );
  });

  it('explains a story that was never in progress', () => {
    const row = query('kn-kanban-metrics-story-4');
    expect(row?.querySelectorAll('td')[0]?.textContent?.trim()).toBe('—');
    expect(query('kn-kanban-metrics-story-cycle-4')?.textContent).toContain(
      'kanbanMetrics.noCycleTime',
    );
  });
});
