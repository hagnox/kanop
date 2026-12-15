// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Project } from '../../model/project';
import { AssistantMessage, AssistantStatus } from '../../model/assistant';
import {
  AssistantChat,
  AssistantFailure,
  AssistantRunning,
} from '../../core/assistant/assistant-chat';
import { ProjectContext } from '../../core/project/project-context';
import { AssistantPanel } from './assistant-panel';

const ON: AssistantStatus = {
  enabled: true,
  projectAllowed: true,
  capReached: false,
  resetsAt: null,
};

describe('AssistantPanel', () => {
  let fixture: ComponentFixture<AssistantPanel>;
  const project = signal<Project | null>({ id: 5, name: 'Kanop' } as Project);
  const chat = {
    status: signal<AssistantStatus | null>(ON),
    conversation: signal<{ id: number; title: string; projectId: number | null } | null>(null),
    messages: signal<readonly AssistantMessage[]>([]),
    loading: signal(false),
    loadFailed: signal(false),
    streaming: signal(false),
    running: signal<AssistantRunning | null>(null),
    failure: signal<AssistantFailure | null>(null),
    stopped: signal(false),
    draft: signal(''),
    waiting: signal(false),
    syncWithContext: vi.fn(),
    reload: vi.fn(),
    send: vi.fn(),
    retry: vi.fn(),
    stop: vi.fn(),
    confirm: vi.fn(),
    cancel: vi.fn(),
    newConversation: vi.fn(),
    delete: vi.fn(),
  };
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    vi.clearAllMocks();
    project.set({ id: 5, name: 'Kanop' } as Project);
    chat.status.set(ON);
    chat.messages.set([]);
    chat.streaming.set(false);
    chat.running.set(null);
    chat.failure.set(null);
    chat.draft.set('');
    chat.loading.set(false);
    await TestBed.configureTestingModule({
      imports: [
        AssistantPanel,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              assistant: {
                rights: 'Acts with your rights',
                running: 'Reading {{what}}…',
                subjects: { sprint: 'the sprint' },
                examples: { sprint: 'What is left?' },
                context: { project: 'Project: {{name}}' },
              },
              errors: { ASSISTANT_PROVIDER_FAILED: 'The provider did not answer.' },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AssistantChat, useValue: chat },
        { provide: ProjectContext, useValue: { project } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AssistantPanel);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });

  afterEach(() => (fixture.nativeElement as HTMLElement).remove());

  it('says it acts with the user rights and shows the conversation for the page project', () => {
    expect(el('kn-assistant-panel-rights')?.textContent?.trim()).toBe('Acts with your rights');
    expect(el('kn-assistant-panel-project-chip')?.textContent).toContain('Project: Kanop');
    expect(el('kn-assistant-panel-log')?.getAttribute('role')).toBe('log');
    expect(el('kn-assistant-panel-log')?.getAttribute('aria-live')).toBe('polite');
    expect(chat.syncWithContext).toHaveBeenCalled();
    expect(document.activeElement).toBe(el('kn-assistant-panel-input'));
  });

  it('offers examples on the first open, which fill the composer', async () => {
    el('kn-assistant-panel-example-sprint')!.click();
    expect(chat.draft()).toBe('What is left?');
  });

  it('leaves the project out with its chip', async () => {
    el('kn-assistant-panel-project-chip-remove')!.click();
    await fixture.whenStable();
    expect(el('kn-assistant-panel-project-chip')).toBeNull();
    expect(chat.syncWithContext).toHaveBeenCalledTimes(2);
  });

  it('sends with Enter, keeps Shift+Enter for a new line', async () => {
    chat.draft.set('Hello');
    await fixture.whenStable();
    const input = el('kn-assistant-panel-input')!;
    const shifted = new KeyboardEvent('keydown', {
      key: 'Enter',
      shiftKey: true,
      cancelable: true,
    });
    input.dispatchEvent(shifted);
    expect(shifted.defaultPrevented).toBe(false);
    expect(chat.send).not.toHaveBeenCalled();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(chat.send).toHaveBeenCalled();
  });

  it('names the read under way and offers Stop while it streams', async () => {
    chat.streaming.set(true);
    chat.running.set({ toolName: 'get_sprint', arguments: { projectId: 5, sprintId: 12 } });
    await fixture.whenStable();
    expect(el('kn-assistant-panel-running')?.textContent).toBe('Reading the sprint 12…');
    expect(el('kn-assistant-panel-send-button')).toBeNull();
    el('kn-assistant-panel-stop-button')!.click();
    expect(chat.stop).toHaveBeenCalled();
  });

  it('shows a provider failure with Retry', async () => {
    chat.failure.set({ code: 'ASSISTANT_PROVIDER_FAILED', resetsAt: null, retry: 'Hello' });
    await fixture.whenStable();
    expect(el('kn-assistant-panel-error-text')?.textContent).toBe('The provider did not answer.');
    el('kn-assistant-panel-retry-button')!.click();
    expect(chat.retry).toHaveBeenCalled();
  });

  it('explains a project the assistant may not use, and goes on without it', async () => {
    chat.status.set({ ...ON, projectAllowed: false });
    await fixture.whenStable();
    expect(el('kn-assistant-panel-not-allowed')).toBeTruthy();
    expect((el('kn-assistant-panel-input') as HTMLTextAreaElement).disabled).toBe(true);
    el('kn-assistant-panel-leave-out-project')!.click();
    await fixture.whenStable();
    expect(el('kn-assistant-panel-not-allowed')).toBeNull();
  });

  it('says when the cap is reached or the assistant is off', async () => {
    chat.status.set({ ...ON, capReached: true, resetsAt: '2026-12-03T00:00:00Z' });
    await fixture.whenStable();
    expect(el('kn-assistant-panel-cap')).toBeTruthy();
    chat.status.set({ enabled: false, projectAllowed: null, capReached: false, resetsAt: null });
    await fixture.whenStable();
    expect(el('kn-assistant-panel-off')).toBeTruthy();
    expect(el('kn-assistant-panel-example-sprint')).toBeNull();
  });

  it('shows a skeleton while the history loads', async () => {
    chat.loading.set(true);
    await fixture.whenStable();
    expect(el('kn-assistant-panel-loading')).toBeTruthy();
    expect(el('kn-assistant-panel-intro')).toBeNull();
  });

  it('closes with Escape and its close button', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    el('kn-assistant-panel-input')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    el('kn-assistant-panel-close-button')!.click();
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('closes with ] from an empty composer only', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const key = () =>
      el('kn-assistant-panel-input')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: ']', bubbles: true, cancelable: true }),
      );
    chat.draft.set('a[1');
    expect(key()).toBe(true);
    chat.draft.set('');
    expect(key()).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('says when the last turn was stopped', async () => {
    chat.stopped.set(true);
    await fixture.whenStable();
    expect(el('kn-assistant-panel-stopped')?.textContent).toContain('assistant.stopped');
  });
});
