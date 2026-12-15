// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Sprint } from '../../model/planning';
import { SprintOption } from './sprint-option';

describe('SprintOption', () => {
  it('shows the label, the state and the dates of the sprint', async () => {
    await TestBed.configureTestingModule({
      imports: [
        SprintOption,
        TranslocoTestingModule.forRoot({
          langs: { en: { planning: { state: { IN_PROGRESS: 'In progress' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(SprintOption);
    fixture.componentRef.setInput('sprint', {
      id: 8,
      state: 'IN_PROGRESS',
      startDate: '2026-01-01',
      endDate: '2026-01-14',
    } as Sprint);
    fixture.componentRef.setInput('label', 'Sprint 2');
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sprint 2');
    expect(text).toContain('In progress');
    expect(text).toMatch(/2026/);
  });
});
