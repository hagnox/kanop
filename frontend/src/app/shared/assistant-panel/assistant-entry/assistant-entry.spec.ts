// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { AssistantMessage } from '../../../model/assistant';
import { AssistantEntry } from './assistant-entry';

function message(change: Partial<AssistantMessage>): AssistantMessage {
  return {
    id: 1,
    role: 'TOOL',
    content: null,
    toolName: null,
    toolError: false,
    arguments: null,
    before: null,
    confirmation: null,
    createdAt: '',
    ...change,
  };
}

@Component({ template: '' })
class Blank {}

describe('AssistantEntry', () => {
  let fixture: ComponentFixture<AssistantEntry>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AssistantEntry,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              assistant: {
                tool: {
                  read: 'Read: {{what}}',
                  done: 'Done: {{what}}',
                  cancelled: 'Cancelled: {{what}}',
                  refused: 'Refused by your rights: {{what}}',
                  failed: 'Failed: {{what}}',
                },
                subjects: { sprint: 'the sprint' },
                tools: { plan_story: 'Plan the story' },
                links: { storyNamed: 'Story {{name}}', story: 'Story #{{id}}' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([{ path: '**', component: Blank }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AssistantEntry);
    fixture.componentRef.setInput('project', 'KAN');
  });

  async function show(value: AssistantMessage): Promise<void> {
    fixture.componentRef.setInput('message', value);
    await fixture.whenStable();
  }

  it("shows the user's message as typed", async () => {
    await show(message({ role: 'USER', content: 'Plan <b>Login</b>\nplease' }));
    expect(el('kn-assistant-entry-user')?.textContent?.trim()).toBe('Plan <b>Login</b>\nplease');
  });

  it("renders the assistant's answer as Markdown", async () => {
    await show(message({ role: 'ASSISTANT', content: '**Two** stories' }));
    expect(el('kn-assistant-entry-assistant')?.querySelector('strong')?.textContent).toBe('Two');
  });

  it('names a read by what it read', async () => {
    await show(message({ toolName: 'get_sprint', arguments: { projectId: 5, sprintId: 12 } }));
    expect(el('kn-assistant-entry-tool-read')?.textContent).toContain('Read: the sprint');
  });

  it('links a confirmed change to the item, which opens its details', async () => {
    await show(
      message({
        toolName: 'plan_story',
        confirmation: 'CONFIRMED',
        arguments: { projectId: 5, storyId: 3, sprintId: 12 },
        before: '{"id":3,"name":"Login"}',
      }),
    );
    expect(el('kn-assistant-entry-tool-done')?.textContent).toContain('Done: Plan the story');
    const link = el('kn-assistant-entry-link') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Story Login');
    expect(link.getAttribute('href')).toBe('/projects/KAN/backlog?story=3');
    const opened = vi.fn();
    fixture.componentInstance.opened.subscribe(opened);
    link.click();
    expect(opened).toHaveBeenCalled();
  });

  it('says a refusal of the rights plainly, with what the server said', async () => {
    await show(
      message({
        toolName: 'plan_story',
        confirmation: 'CONFIRMED',
        toolError: true,
        content: 'FORBIDDEN: only a Product Owner can plan',
      }),
    );
    expect(el('kn-assistant-entry-tool-refused')?.textContent).toContain(
      'Refused by your rights: Plan the story',
    );
    expect(el('kn-assistant-entry-tool-detail')?.textContent).toBe('only a Product Owner can plan');
  });

  it('shows a waiting change as a confirmation card, and no link once cancelled', async () => {
    await show(
      message({ toolName: 'plan_story', confirmation: 'PENDING', arguments: { storyId: 3 } }),
    );
    expect(el('kn-assistant-confirmation')).toBeTruthy();
    await show(
      message({ toolName: 'plan_story', confirmation: 'CANCELLED', arguments: { storyId: 3 } }),
    );
    expect(el('kn-assistant-entry-tool-cancelled')).toBeTruthy();
    expect(el('kn-assistant-entry-link')).toBeNull();
  });
});
