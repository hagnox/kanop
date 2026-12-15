// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Project } from '../../model/project';
import { ProjectContext } from '../project/project-context';
import { AssistantContext } from './assistant-context';

describe('AssistantContext', () => {
  const project = signal<Project | null>(null);
  let context: AssistantContext;

  beforeEach(() => {
    project.set({ id: 5, name: 'Kanop' } as Project);
    TestBed.configureTestingModule({
      providers: [{ provide: ProjectContext, useValue: { project } }],
    });
    context = TestBed.inject(AssistantContext);
    TestBed.tick();
  });

  it('offers the page project and sprint, each can be left out', () => {
    context.pageSprint.set({ id: 12, name: 'Sprint 12' });
    TestBed.tick();
    expect(context.projectId()).toBe(5);
    expect(context.sprintId()).toBe(12);
    context.leaveOutSprint();
    expect(context.sprintId()).toBeNull();
    expect(context.projectId()).toBe(5);
    context.leaveOutProject();
    expect(context.projectId()).toBeNull();
  });

  it('never sends a sprint without its project', () => {
    context.pageSprint.set({ id: 12, name: 'Sprint 12' });
    TestBed.tick();
    context.leaveOutProject();
    expect(context.sprint()).toBeNull();
  });

  it('offers them again on another page', () => {
    context.leaveOutProject();
    project.set({ id: 6, name: 'Other' } as Project);
    TestBed.tick();
    expect(context.projectId()).toBe(6);
  });
});
