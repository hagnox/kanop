// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { TaskStateBadge } from './task-state';

describe('TaskStateBadge', () => {
  async function render(state: 'TODO' | 'DONE', blocked: boolean): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [
        TaskStateBadge,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(TaskStateBadge);
    fixture.componentRef.setInput('task', { state, blocked });
    fixture.componentRef.setInput('testId', 'row');
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the state badge, after a labelled lock when blocked', async () => {
    const host = await render('TODO', true);
    expect(host.querySelector('[tuiBadge]')?.textContent?.trim()).toBe('board.state.TODO');
    expect(host.querySelector('[data-testid="row-blocked"]')?.getAttribute('aria-label')).toBe(
      'board.task.blocked',
    );
  });

  it('has no lock when the task is not blocked', async () => {
    const host = await render('DONE', false);
    expect(host.querySelector('[data-testid="row-blocked"]')).toBeNull();
  });
});
