// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { storyTemplate } from '../../../core/backlog/testing';
import { repository } from '../../../core/scm/testing';
import { StoryTemplate } from '../../../model/story-template';
import { StoryTemplateForm, templateRequest } from './story-template-form';

describe('StoryTemplateForm', () => {
  let fixture: ComponentFixture<StoryTemplateForm>;
  let http: HttpTestingController;
  const confirmDiscard = vi.fn();
  const base = '/api/v1/projects/5/story-templates';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        StoryTemplateForm,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { STORY_TEMPLATE_NAME_TAKEN: 'Name taken' },
              settings: { templates: { taskMoved: '{{ name }} moved to {{ position }}.' } },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
        { provide: TuiDialogService, useValue: { open: confirmDiscard } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    confirmDiscard.mockReset().mockReturnValue(of(true));
  });

  afterEach(() => http.verify());

  async function render(template: StoryTemplate | null, repositories = [repository()]) {
    fixture = TestBed.createComponent(StoryTemplateForm);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('template', template);
    fixture.componentRef.setInput('repositories', repositories);
    await fixture.whenStable();
  }

  async function type(testid: string, value: string): Promise<void> {
    const input = query<HTMLInputElement>(testid)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function save(): Promise<void> {
    query<HTMLFormElement>('kn-story-template-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  it('builds a trimmed request with the tasks in order', () => {
    expect(
      templateRequest({
        name: ' Feature ',
        description: '  ',
        storyType: 'DEFECT',
        color: '#22c55e',
        tasks: [
          { name: ' Code ', estimation: 2, color: '#ffcc01', description: '', repositoryId: 8 },
          {
            name: 'Review',
            estimation: null,
            color: '#ffcc01',
            description: 'Peer',
            repositoryId: null,
          },
        ],
      }),
    ).toEqual({
      name: 'Feature',
      description: null,
      storyType: 'DEFECT',
      color: '#22c55e',
      tasks: [
        { name: 'Code', description: null, estimation: 2, color: '#ffcc01', repositoryId: 8 },
        {
          name: 'Review',
          description: 'Peer',
          estimation: null,
          color: '#ffcc01',
          repositoryId: null,
        },
      ],
    });
  });

  it('creates a template with the tasks in the order set with the keyboard', async () => {
    const saved = vi.fn();
    await render(null);
    fixture.componentInstance.saved.subscribe(saved);
    await type('kn-story-template-name-input', 'Feature');
    query('kn-story-template-add-task')!.click();
    query('kn-story-template-add-task')!.click();
    await fixture.whenStable();
    await type('kn-story-template-task-0-name', 'Code');
    await type('kn-story-template-task-1-name', 'Review');
    query('kn-story-template-task-1-up')!.click();
    await fixture.whenStable();
    expect(query('kn-story-template-announcer')!.textContent).toContain('Review');
    await save();

    const request = http.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body.name).toBe('Feature');
    expect(request.request.body.tasks.map((task: { name: string }) => task.name)).toEqual([
      'Review',
      'Code',
    ]);
    const created = storyTemplate({ id: 9, name: 'Feature' });
    request.flush(created);
    expect(saved).toHaveBeenCalledWith(created);
  });

  it('replaces the task list of an existing template, without a removed task', async () => {
    await render(storyTemplate({ id: 8 }));
    expect(query<HTMLInputElement>('kn-story-template-task-0-name')!.value).toBe('Code');
    query('kn-story-template-task-0-remove')!.click();
    await fixture.whenStable();
    await save();
    const request = http.expectOne(`${base}/8`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.tasks).toEqual([
      { name: 'Review', description: null, estimation: null, color: null, repositoryId: null },
    ]);
    request.flush(storyTemplate({ id: 8 }));
  });

  it('requires the task names', async () => {
    await render(null);
    await type('kn-story-template-name-input', 'Feature');
    query('kn-story-template-add-task')!.click();
    await fixture.whenStable();
    await save();
    http.expectNone(base);
  });

  it('shows a taken name under the name field', async () => {
    await render(null);
    await type('kn-story-template-name-input', 'Feature');
    await save();
    http
      .expectOne(base)
      .flush({ code: 'STORY_TEMPLATE_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(query('kn-story-template-name-error')!.textContent).toContain('Name taken');
    await type('kn-story-template-name-input', 'Feature 2');
    expect(query('kn-story-template-name-error')!.textContent).not.toContain('Name taken');
  });

  it('sends no colour for a task without one, and keeps a chosen one', async () => {
    await render(storyTemplate({ id: 8 }));
    fixture.componentInstance['tasks'].at(0).controls.color.setValue('#3b82f6');
    await save();
    const request = http.expectOne(`${base}/8`);
    expect(request.request.body.tasks.map((task: { color: string | null }) => task.color)).toEqual([
      '#3b82f6',
      null,
    ]);
    request.flush(storyTemplate({ id: 8 }));
  });

  it('folds the task description, unfolded when the task has one', async () => {
    await render(
      storyTemplate({
        tasks: [
          {
            id: 1,
            position: 1,
            name: 'Code',
            description: 'Pair',
            estimation: null,
            color: null,
            repositoryId: null,
          },
          {
            id: 2,
            position: 2,
            name: 'Review',
            description: null,
            estimation: null,
            color: null,
            repositoryId: null,
          },
        ],
      }),
    );
    expect(query('kn-story-template-task-0-description')).toBeTruthy();
    expect(query('kn-story-template-task-1-description')).toBeNull();
    query('kn-story-template-task-1-description-toggle')!.click();
    await fixture.whenStable();
    expect(query('kn-story-template-task-1-description')).toBeTruthy();
    query('kn-story-template-task-0-description-toggle')!.click();
    await fixture.whenStable();
    expect(query('kn-story-template-task-0-description')).toBeNull();
  });

  it('keeps the repository of each task and offers it only with linked repositories', async () => {
    const template = storyTemplate({ id: 8 });
    template.tasks[0] = { ...template.tasks[0], repositoryId: 8 };
    await render(template, [repository({ id: 8, fullPath: 'acme/platform/backend' })]);
    expect(query<HTMLInputElement>('kn-story-template-task-0-repository')!.value).toBe(
      'acme/platform/backend',
    );
    expect(query<HTMLInputElement>('kn-story-template-task-1-repository')!.value).toBe('');
    fixture.componentInstance['tasks'].at(1).controls.repositoryId.setValue(8);
    await save();
    const request = http.expectOne(`${base}/8`);
    expect(
      request.request.body.tasks.map((task: { repositoryId: number | null }) => task.repositoryId),
    ).toEqual([8, 8]);
    request.flush(storyTemplate({ id: 8 }));
  });

  it('has no repository field without linked repository, and keeps the stored one', async () => {
    const template = storyTemplate({ id: 8 });
    template.tasks[0] = { ...template.tasks[0], repositoryId: 8 };
    await render(template, []);
    expect(query('kn-story-template-task-0-repository')).toBeNull();
    await save();
    const request = http.expectOne(`${base}/8`);
    expect(request.request.body.tasks[0].repositoryId).toBe(8);
    request.flush(storyTemplate({ id: 8 }));
  });

  describe('cancel', () => {
    const cancelled = vi.fn();

    beforeEach(() => cancelled.mockReset());

    it('closes at once when nothing changed', async () => {
      await render(storyTemplate({ id: 8 }));
      fixture.componentInstance.cancelled.subscribe(cancelled);
      query('kn-story-template-cancel')!.click();
      expect(confirmDiscard).not.toHaveBeenCalled();
      expect(cancelled).toHaveBeenCalled();
    });

    it('asks before discarding a reorder or an edit', async () => {
      await render(storyTemplate({ id: 8 }));
      fixture.componentInstance.cancelled.subscribe(cancelled);
      query('kn-story-template-task-0-down')!.click();
      await fixture.whenStable();
      confirmDiscard.mockReturnValue(of(false));
      query('kn-story-template-cancel')!.click();
      expect(confirmDiscard).toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
      confirmDiscard.mockReturnValue(of(true));
      query('kn-story-template-cancel')!.click();
      expect(cancelled).toHaveBeenCalled();
    });
  });
});
