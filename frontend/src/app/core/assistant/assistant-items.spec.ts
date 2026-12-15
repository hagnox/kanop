// SPDX-License-Identifier: AGPL-3.0-only
import { AssistantMessage } from '../../model/assistant';
import {
  assistantItemLinks,
  humanize,
  isDeletion,
  toolSubject,
  toolTargetId,
} from './assistant-items';

function tool(change: Partial<AssistantMessage>): AssistantMessage {
  return {
    id: 1,
    role: 'TOOL',
    content: null,
    toolName: 'get_story',
    toolError: false,
    arguments: null,
    before: null,
    confirmation: null,
    createdAt: '',
    ...change,
  };
}

describe('assistant items', () => {
  it('links the story, feature and task a tool names to the pages that show them', () => {
    const links = assistantItemLinks(
      tool({
        toolName: 'plan_story',
        arguments: { projectId: 5, storyId: 3, sprintId: 12 },
        before: '{"id":3,"name":"Login"}',
      }),
      'KAN',
    );
    expect(links).toEqual([
      {
        kind: 'story',
        id: 3,
        name: 'Login',
        commands: ['/projects', 'KAN', 'backlog'],
        queryParams: { story: 3 },
      },
    ]);
    const task = assistantItemLinks(tool({ arguments: { taskId: 9, featureId: 2 } }), 5);
    expect(task.map((link) => [link.kind, link.commands.at(-1)])).toEqual([
      ['feature', 'features'],
      ['task', 'board'],
    ]);
  });

  it('links the item a create_ tool answered with, not a failed one', () => {
    const created = tool({ toolName: 'create_story', content: '{"id":44,"name":"New"}' });
    expect(assistantItemLinks(created, 5).map((link) => link.id)).toEqual([44]);
    expect(assistantItemLinks({ ...created, toolError: true }, 5)).toEqual([]);
  });

  it('links nothing outside a project or for broken ids', () => {
    expect(assistantItemLinks(tool({ arguments: { storyId: 3 } }), null)).toEqual([]);
    expect(assistantItemLinks(tool({ arguments: { storyId: '3' } }), 5)).toEqual([]);
  });

  it('names tools and their subjects', () => {
    expect(toolSubject('list_acceptance_tests')).toBe('acceptance_tests');
    expect(toolTargetId({ projectId: 5, sprintId: 12 })).toBe(12);
    expect(toolTargetId({ projectId: 5 })).toBeNull();
    expect(humanize('plan_story')).toBe('Plan story');
    expect(humanize('responsibleId')).toBe('Responsible id');
    expect(isDeletion('delete_task')).toBe(true);
    expect(isDeletion('update_task')).toBe(false);
  });
});
