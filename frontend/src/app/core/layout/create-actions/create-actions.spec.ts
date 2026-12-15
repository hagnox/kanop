// SPDX-License-Identifier: AGPL-3.0-only
import {
  DestroyRef,
  EnvironmentInjector,
  WritableSignal,
  createEnvironmentInjector,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CreateAction, CreateActions } from './create-actions';

describe('CreateActions', () => {
  const action = (id: string, available = true): CreateAction => ({
    id,
    label: id,
    icon: '@tui.plus',
    available: signal(available),
    run: vi.fn(),
  });

  it('lists the available actions while their owner lives', () => {
    const service = TestBed.inject(CreateActions);
    const owner = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const story = action('story');
    const task = action('task', false);
    service.register([story, task], owner.get(DestroyRef));
    expect(service.actions()).toEqual([story]);

    (task.available as WritableSignal<boolean>).set(true);
    expect(service.actions()).toEqual([story, task]);

    owner.destroy();
    expect(service.actions()).toEqual([]);
  });

  it('registers from an injection context', () => {
    const service = TestBed.inject(CreateActions);
    const owner = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const story = action('story');
    owner.runInContext(() => service.register([story]));
    expect(service.actions()).toEqual([story]);
    owner.destroy();
    expect(service.actions()).toEqual([]);
  });

  it('runs an available action by id, and nothing for an unavailable one', () => {
    const service = TestBed.inject(CreateActions);
    const story = action('story');
    const task = action('task', false);
    service.register([story, task], TestBed.inject(DestroyRef));
    service.run('story');
    service.run('task');
    service.run('unknown');
    expect(story.run).toHaveBeenCalledOnce();
    expect(task.run).not.toHaveBeenCalled();
  });

  it('tells the open page what an action created', () => {
    const service = TestBed.inject(CreateActions);
    const created: string[] = [];
    service.created.subscribe((id) => created.push(id));
    service.announceCreated('story');
    expect(created).toEqual(['story']);
  });
});
