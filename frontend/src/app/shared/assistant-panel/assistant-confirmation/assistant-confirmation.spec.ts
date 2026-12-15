// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { AssistantMessage } from '../../../model/assistant';
import { AssistantConfirmation } from './assistant-confirmation';

const PLAN: AssistantMessage = {
  id: 20,
  role: 'TOOL',
  content: null,
  toolName: 'plan_story',
  toolError: false,
  arguments: { projectId: 5, storyId: 3, sprintId: 12 },
  before: '{"id":3,"name":"Login","sprintId":null}',
  confirmation: 'PENDING',
  createdAt: '',
};

describe('AssistantConfirmation', () => {
  let fixture: ComponentFixture<AssistantConfirmation>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AssistantConfirmation,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              assistant: {
                tools: { plan_story: 'Plan the story' },
                fields: { sprintId: 'Sprint' },
                confirmation: {
                  deleteNamed: '"{{name}}" will be deleted.',
                  deleteButton: 'Delete',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(AssistantConfirmation);
  });

  async function show(message: AssistantMessage, busy = false): Promise<void> {
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('busy', busy);
    await fixture.whenStable();
  }

  it('shows the change before -> after, without the project or the item id', async () => {
    await show(PLAN);
    expect(el('kn-assistant-confirmation-action')?.textContent?.trim()).toBe('Plan the story');
    expect(el('kn-assistant-confirmation-item')?.textContent?.trim()).toBe('Login');
    const row = el('kn-assistant-confirmation-row-sprintId')!;
    expect(row.querySelector('dt')?.textContent?.trim()).toBe('Sprint');
    expect(row.querySelector('.before')?.textContent).toBe('—');
    expect(row.querySelector('.after')?.textContent).toBe('12');
    expect(el('kn-assistant-confirmation-row-storyId')).toBeNull();
    expect(el('kn-assistant-confirmation-row-projectId')).toBeNull();
  });

  it('confirms or cancels this change', async () => {
    await show(PLAN);
    const confirmed = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    el('kn-assistant-confirmation-confirm-button')!.click();
    el('kn-assistant-confirmation-cancel-button')!.click();
    expect(confirmed).toHaveBeenCalledWith(20);
    expect(cancelled).toHaveBeenCalledWith(20);
  });

  it('names what a deletion deletes, on a destructive button', async () => {
    await show({
      ...PLAN,
      toolName: 'delete_task',
      arguments: { projectId: 5, taskId: 9 },
      before: '{"id":9,"name":"Write the tests"}',
    });
    expect(el('kn-assistant-confirmation-deletion')?.textContent?.trim()).toBe(
      '"Write the tests" will be deleted.',
    );
    const button = el('kn-assistant-confirmation-confirm-button')!;
    expect(button.textContent?.trim()).toBe('Delete');
    expect(button.getAttribute('data-appearance')).toBe('primary-destructive');
  });

  it('waits while another turn runs, and while this one runs', async () => {
    await show(PLAN, true);
    expect((el('kn-assistant-confirmation-confirm-button') as HTMLButtonElement).disabled).toBe(
      true,
    );
    await show({ ...PLAN, confirmation: 'RUNNING' }, true);
    expect((el('kn-assistant-confirmation-cancel-button') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
