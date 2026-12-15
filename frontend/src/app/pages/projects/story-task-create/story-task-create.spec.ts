// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { task } from '../../../core/backlog/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { StoryTaskCreate } from './story-task-create';

describe('StoryTaskCreate', () => {
  let fixture: ComponentFixture<StoryTaskCreate>;
  let http: HttpTestingController;
  const notify = vi.fn(() => of(undefined));
  const url = '/api/v1/projects/5/stories/10/tasks';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`)!;

  beforeEach(async () => {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        StoryTaskCreate,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              details: {
                tasks: {
                  created: 'Task {{ ref }} created.',
                  addDescription: 'Add a description',
                  hideDescription: 'Hide the description',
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
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    TestBed.inject(ProjectContext).set({ id: 5, pkey: 'KAN', myRoles: [] } as unknown as Project);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoryTaskCreate);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function type(testid: string, value: string): Promise<void> {
    const input = query<HTMLInputElement>(testid);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function show(): Promise<void> {
    query('kn-story-tasks-create-open').click();
    await fixture.whenStable();
  }

  async function submit(): Promise<void> {
    query<HTMLFormElement>('kn-story-tasks-create-form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  it('is one "New task" line until activated, then takes the focus in the name', async () => {
    expect(query('kn-story-tasks-create-form')).toBeNull();
    expect(query('kn-story-tasks-create-open')).toBeTruthy();
    expect((fixture.nativeElement as HTMLElement).classList.contains('open')).toBe(false);

    await show();

    expect(query('kn-story-tasks-create-form')).toBeTruthy();
    expect(query('kn-story-tasks-create-open')).toBeNull();
    expect(document.activeElement).toBe(query('kn-story-tasks-create-name-input'));
  });

  it('folds on Escape without closing the panel, keeps the draft and refocuses the line', async () => {
    await show();
    await type('kn-story-tasks-create-name-input', 'Draft');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const reachedPanel = vi.fn();
    (fixture.nativeElement as HTMLElement).parentElement?.addEventListener('keydown', reachedPanel);
    query('kn-story-tasks-create-name-input').dispatchEvent(escape);
    await fixture.whenStable();

    expect(query('kn-story-tasks-create-form')).toBeNull();
    expect(reachedPanel).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(query('kn-story-tasks-create-open'));
    await show();
    expect(query<HTMLInputElement>('kn-story-tasks-create-name-input').value).toBe('Draft');
  });

  it('asks for a name before calling the API', async () => {
    await show();
    await submit();
    http.expectNone(url);
    expect(query('kn-story-tasks-create-name-error').textContent?.trim()).not.toBe('');
  });

  it('creates the task with its name and estimation, then clears the form', async () => {
    await show();
    const created = vi.fn();
    fixture.componentInstance.created.subscribe(created);
    await type('kn-story-tasks-create-name-input', '  Write API ');
    await type('kn-story-tasks-create-estimation-input', '3');
    await submit();

    const request = http.expectOne(url);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Write API',
      description: '',
      notes: '',
      estimation: 3,
      color: null,
    });
    request.flush(task({ id: 3, uid: 7 }));
    await fixture.whenStable();

    expect(created).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
    expect(notify).toHaveBeenCalledWith('Task KAN-T7 created.', { appearance: 'positive' });
    expect(query<HTMLInputElement>('kn-story-tasks-create-name-input').value).toBe('');
    expect(document.activeElement).toBe(query('kn-story-tasks-create-name-input'));
  });

  it('keeps the description collapsed until asked, and sends it trimmed', async () => {
    await show();
    expect(query('kn-story-tasks-create-description-input')).toBeNull();
    const toggle = query('kn-story-tasks-create-description-toggle');
    expect(toggle.textContent?.trim()).toBe('Add a description');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.textContent?.trim()).toBe('Hide the description');
    const description = query('kn-story-tasks-create-description-input');
    const add = query('kn-story-tasks-create-button');
    expect(
      description.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await type('kn-story-tasks-create-name-input', 'Write API');
    await type('kn-story-tasks-create-description-input', ' Use the v2 endpoint ');
    await submit();
    const request = http.expectOne(url);
    expect(request.request.body.description).toBe('Use the v2 endpoint');
    request.flush(task({ id: 3, uid: 7 }));
    await fixture.whenStable();
    expect(query('kn-story-tasks-create-description-input')).toBeNull();
  });

  it('keeps the typed name when the server refuses', async () => {
    await show();
    await type('kn-story-tasks-create-name-input', 'Write API');
    await submit();
    http.expectOne(url).flush({ code: 'STORY_DONE' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith(expect.any(String), { appearance: 'negative' });
    expect(query<HTMLInputElement>('kn-story-tasks-create-name-input').value).toBe('Write API');
  });
});
