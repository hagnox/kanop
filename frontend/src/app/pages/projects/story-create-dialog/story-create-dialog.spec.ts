// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { feature, story, storyTemplate } from '../../../core/backlog/testing';
import { StoryCreateDialog } from './story-create-dialog';

describe('StoryCreateDialog', () => {
  let fixture: ComponentFixture<StoryCreateDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;

  beforeEach(async () => {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        StoryCreateDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { STORY_NAME_TAKEN: 'taken' },
              backlog: {
                create: {
                  templateTasksOther: 'Creates {{ count }} tasks: {{ names }}.',
                  templateTasksMore: 'Creates {{ count }} tasks: {{ names }} and {{ more }} more.',
                },
              },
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
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { projectId: 5, pkey: 'KAN', features: [feature()], stories: [story()] },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoryCreateDialog);
    await fixture.whenStable();
  });

  const noTemplate = async () => {
    http.expectOne('/api/v1/projects/5/story-templates').flush([]);
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('shows no error state before the first submit', async () => {
    await noTemplate();
    const name = el('kn-story-create-name-input');
    name.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(name.closest('tui-textfield')?.getAttribute('data-mode')).toBe('valid');
    el('kn-story-create-submit-button').click();
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/stories');
    expect(name.closest('tui-textfield')?.getAttribute('data-mode')).toBe('invalid');
  });

  it('does not call the API while the name is empty', async () => {
    await noTemplate();
    el('kn-story-create-submit-button').click();
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/stories');
    expect(el('kn-story-create-name-error')).toBeTruthy();
  });

  it('creates a USER_STORY by default and completes with the story', async () => {
    await noTemplate();
    expect(el('kn-story-create-template-select')).toBeNull();
    const input = el('kn-story-create-name-input');
    input.value = 'Login';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el('kn-story-create-submit-button').click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/projects/5/stories');
    expect(req.request.body.name).toBe('Login');
    expect(req.request.body.type).toBe('USER_STORY');
    expect(req.request.body.color).toBe('');
    req.flush(story({ id: 99 }));
    expect(completeWith).toHaveBeenCalled();
  });

  it('keeps the dialog open and flags a duplicate name', async () => {
    await noTemplate();
    const input = el('kn-story-create-name-input');
    input.value = 'Login';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el('kn-story-create-submit-button').click();
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/stories')
      .flush({ code: 'STORY_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(completeWith).not.toHaveBeenCalled();
    expect(el('kn-story-create-name-error').textContent).toContain('taken');
  });

  it('lists only the first task names of a long template, counting the rest', async () => {
    const tasks = Array.from({ length: 50 }, (_, index) => ({
      id: index,
      position: index + 1,
      name: `Task ${index + 1}`,
      description: null,
      estimation: null,
      color: null,
      repositoryId: null,
    }));
    http.expectOne('/api/v1/projects/5/story-templates').flush([storyTemplate({ id: 8, tasks })]);
    await fixture.whenStable();
    const component = fixture.componentInstance as unknown as {
      form: { controls: { templateId: { setValue(id: number): void } } };
    };
    component.form.controls.templateId.setValue(8);
    await fixture.whenStable();
    expect(el('kn-story-create-template-tasks').textContent).toContain(
      'Creates 50 tasks: Task 1, Task 2, Task 3 and 47 more.',
    );
  });

  it('creates the story from a template: its type, description and tasks', async () => {
    http
      .expectOne('/api/v1/projects/5/story-templates')
      .flush([storyTemplate({ id: 8, storyType: 'DEFECT', description: 'Steps' })]);
    await fixture.whenStable();
    const component = fixture.componentInstance as unknown as {
      form: { controls: { templateId: { setValue(id: number): void } } };
    };
    component.form.controls.templateId.setValue(8);
    await fixture.whenStable();
    expect(el('kn-story-create-template-tasks').textContent).toContain(
      'Creates 2 tasks: Code, Review.',
    );
    expect(el('kn-story-create-description-input').value).toBe('Steps');

    const input = el('kn-story-create-name-input');
    input.value = 'Crash on save';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el('kn-story-create-submit-button').click();
    const req = http.expectOne('/api/v1/projects/5/stories');
    expect(req.request.body).toEqual(
      expect.objectContaining({ type: 'DEFECT', description: 'Steps', templateId: 8 }),
    );
    req.flush(story({ id: 99, templateId: 8 }));
    expect(completeWith).toHaveBeenCalled();
  });

  it('sends the picked colour', async () => {
    await noTemplate();
    const input = el('kn-story-create-name-input');
    input.value = 'Ship';
    input.dispatchEvent(new Event('input'));
    el('kn-story-create-color-swatch-green').click();
    await fixture.whenStable();
    el('kn-story-create-submit-button').click();
    const req = http.expectOne('/api/v1/projects/5/stories');
    expect(req.request.body.color).toBe('#22c55e');
    req.flush(story({ id: 99, color: '#22c55e' }));
  });

  it('takes the template colour when none is picked yet', async () => {
    http
      .expectOne('/api/v1/projects/5/story-templates')
      .flush([storyTemplate({ id: 8, color: '#3b82f6' })]);
    await fixture.whenStable();
    const component = fixture.componentInstance as unknown as {
      form: { controls: { templateId: { setValue(id: number): void } } };
    };
    component.form.controls.templateId.setValue(8);
    await fixture.whenStable();
    expect((el('kn-story-create-color-swatch-blue') as HTMLInputElement).checked).toBe(true);
  });
});
