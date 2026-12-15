// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { storyTemplate } from '../../../core/backlog/testing';
import { flushRepositories, repository } from '../../../core/scm/testing';
import { StoryTemplatesEditor } from './story-templates-editor';

describe('StoryTemplatesEditor', () => {
  let fixture: ComponentFixture<StoryTemplatesEditor>;
  let http: HttpTestingController;
  const confirm = vi.fn(() => of(true));
  const base = '/api/v1/projects/5/story-templates';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(editable: boolean, templates = [storyTemplate({ id: 8 })]) {
    await TestBed.configureTestingModule({
      imports: [
        StoryTemplatesEditor,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoryTemplatesEditor);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('editable', editable);
    await fixture.whenStable();
    http.expectOne(base).flush(templates);
    await fixture.whenStable();
  }

  afterEach(() => {
    flushRepositories(http);
    http.verify();
  });

  it('lists the templates with their task count', async () => {
    await render(true);
    expect(query('kn-story-template-8-name')!.textContent).toContain('Feature');
    expect(query('kn-story-templates-new')).toBeTruthy();
  });

  it('opens the editor of a template and reloads after save', async () => {
    await render(true);
    query('kn-story-template-8-edit')!.click();
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-story-template-name-input')!.value).toBe('Feature');
    query<HTMLFormElement>('kn-story-template-form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${base}/8`).flush(storyTemplate({ id: 8 }));
    await fixture.whenStable();
    http.expectOne(base).flush([storyTemplate({ id: 8 })]);
    await fixture.whenStable();
    expect(query('kn-story-template-form')).toBeNull();
  });

  it('deletes a template after confirmation', async () => {
    await render(true);
    query('kn-story-template-8-delete')!.click();
    expect(confirm).toHaveBeenCalled();
    const request = http.expectOne(`${base}/8`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    http.expectOne(base).flush([]);
    await fixture.whenStable();
    expect(query('kn-story-templates-empty')).toBeTruthy();
  });

  it('moves the focus to a control that stays after deleting a template', async () => {
    await render(true);
    query('kn-story-template-8-delete')!.click();
    http.expectOne(`${base}/8`).flush(null);
    http.expectOne(base).flush([]);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(query('kn-story-templates-new'));
  });

  it('returns the focus to the Edit button after cancelling an edit', async () => {
    await render(true);
    query('kn-story-template-8-edit')!.click();
    await fixture.whenStable();
    query('kn-story-template-cancel')!.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(query('kn-story-template-form')).toBeNull();
    expect(document.activeElement).toBe(query('kn-story-template-8-edit'));
  });

  it('returns the focus to New template after cancelling a creation', async () => {
    await render(true);
    query('kn-story-templates-new')!.click();
    await fixture.whenStable();
    query('kn-story-template-cancel')!.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(document.activeElement).toBe(query('kn-story-templates-new'));
  });

  it('shows the tasks read only to the other members', async () => {
    await render(false);
    expect(query('kn-story-templates-new')).toBeNull();
    expect(query('kn-story-template-8-edit')).toBeNull();
    expect(query('kn-story-template-8-delete')).toBeNull();
    query('kn-story-template-8-toggle')!.click();
    await fixture.whenStable();
    expect(query('kn-story-template-8-details')!.textContent).toContain('Review');
  });

  it('marks a template task with its own colour only', async () => {
    const templateTask = (id: number, color: string | null) => ({
      id,
      position: id,
      name: `Task ${id}`,
      description: null,
      estimation: null,
      color,
      repositoryId: null,
    });
    await render(false, [
      storyTemplate({
        id: 8,
        tasks: [templateTask(81, '#22c55e'), templateTask(82, null), templateTask(83, '#ffcc01')],
      }),
    ]);
    flushRepositories(http, []);
    query('kn-story-template-8-toggle')!.click();
    await fixture.whenStable();
    const mark = (id: number) =>
      query(`kn-story-template-task-${id}-color`)?.querySelector(
        '[data-testid="kn-own-color-mark"]',
      ) as HTMLElement | null | undefined;
    expect(mark(81)?.style.background).toBe('rgb(34, 197, 94)');
    expect(mark(82)).toBeNull();
    expect(mark(83)?.style.background).toBe('rgb(255, 204, 1)');
  });

  it('shows the repository of a template task', async () => {
    await render(false, [
      storyTemplate({
        id: 8,
        tasks: [
          {
            id: 81,
            position: 1,
            name: 'Code',
            description: null,
            estimation: null,
            color: null,
            repositoryId: 8,
          },
        ],
      }),
    ]);
    flushRepositories(http, [repository({ id: 8, fullPath: 'acme/platform/backend' })]);
    query('kn-story-template-8-toggle')!.click();
    await fixture.whenStable();
    expect(query('kn-story-template-task-81-repository')!.textContent).toContain(
      'acme/platform/backend',
    );
  });
});
