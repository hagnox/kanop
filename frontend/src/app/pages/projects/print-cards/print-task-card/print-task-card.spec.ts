// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { story, task } from '../../../../core/backlog/testing';
import { Story } from '../../../../model/backlog';
import { Task } from '../../../../model/task';
import { PrintTaskCard } from './print-task-card';

describe('PrintTaskCard', () => {
  let fixture: ComponentFixture<PrintTaskCard>;
  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(item: Task, parent: Story | null = null) {
    await TestBed.configureTestingModule({
      imports: [
        PrintTaskCard,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(PrintTaskCard);
    fixture.componentRef.setInput('task', item);
    fixture.componentRef.setInput('pkey', 'KAN');
    fixture.componentRef.setInput('story', parent);
    fixture.detectChanges();
  }

  it('shows the key, state, remaining time, parent story and responsible', async () => {
    await render(
      task({
        uid: 5,
        state: 'IN_PROGRESS',
        estimation: 3,
        responsible: { id: 2, username: 'ana', firstName: 'Ana', lastName: 'Lima' },
      }),
      story({ ref: 'KAN-4', name: 'Sign in' }),
    );
    expect(query('kn-print-task-key')?.textContent).toBe('KAN-T5');
    expect(query('kn-print-task-state')?.textContent).toContain('board.state.IN_PROGRESS');
    expect(query('kn-print-task-remaining')?.textContent).toContain('board.task.remainingValue');
    expect(query('kn-print-task-story')?.textContent).toContain('KAN-4 Sign in');
    expect(query('kn-print-task-responsible')?.textContent).toContain('Ana Lima');
  });

  it('names the type of a story-less task and says when nobody holds it', async () => {
    await render(task({ storyId: null, type: 'URGENT', estimation: null, color: null }));
    expect(query('kn-print-task')?.textContent).toContain('board.task.type.URGENT');
    expect(query('kn-print-task-story')).toBeNull();
    expect(query('kn-print-task-remaining')).toBeNull();
    expect(query('kn-print-task-responsible')?.textContent).toContain('board.task.unassigned');
    expect(query('kn-print-task')?.classList).not.toContain('banded');
  });
});
