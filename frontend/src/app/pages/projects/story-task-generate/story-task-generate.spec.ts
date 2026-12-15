// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { storyTemplate, task } from '../../../core/backlog/testing';
import { StoryTaskGenerate, generatedMessage } from './story-task-generate';

const tasks = {
  generated: '{{ created }}, {{ skipped }}.',
  createdCountOne: '{{ count }} task created',
  createdCountOther: '{{ count }} tasks created',
  skippedCountOne: '{{ count }} skipped',
  skippedCountOther: '{{ count }} skipped',
};
const tasksFr = {
  generated: '{{ created }}, {{ skipped }}.',
  createdCountOne: '{{ count }} tâche créée',
  createdCountOther: '{{ count }} tâches créées',
  skippedCountOne: '{{ count }} ignorée',
  skippedCountOther: '{{ count }} ignorées',
};

describe('StoryTaskGenerate', () => {
  let fixture: ComponentFixture<StoryTaskGenerate>;
  let http: HttpTestingController;
  const notify = vi.fn(() => of(undefined));
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        StoryTaskGenerate,
        TranslocoTestingModule.forRoot({
          langs: { en: { details: { tasks } }, fr: { details: { tasks: tasksFr } } },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(templateId: number | null, templates = [storyTemplate({ id: 8 })]) {
    fixture = TestBed.createComponent(StoryTaskGenerate);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    fixture.componentRef.setInput('templateId', templateId);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/story-templates').flush(templates);
    await fixture.whenStable();
  }

  it('is hidden when the project has no template', async () => {
    await render(null, []);
    expect(query('kn-story-tasks-generate')).toBeNull();
  });

  it('waits for a choice when the story has no template', async () => {
    await render(null);
    expect(query<HTMLButtonElement>('kn-story-tasks-generate-button')!.disabled).toBe(true);
  });

  it('applies the template of the story and reports the result', async () => {
    await render(8);
    const generated = vi.fn();
    fixture.componentInstance.generated.subscribe(generated);
    query<HTMLButtonElement>('kn-story-tasks-generate-button')!.click();
    const request = http.expectOne('/api/v1/projects/5/stories/10/apply-template');
    expect(request.request.body).toEqual({ templateId: 8 });
    const result = { created: [task({ id: 1 }), task({ id: 2 })], skipped: ['Review'] };
    request.flush(result);
    expect(notify).toHaveBeenCalledWith('2 tasks created, 1 skipped.', { appearance: 'positive' });
    expect(generated).toHaveBeenCalledWith(result);
  });

  it('focuses the picker once the templates are loaded', async () => {
    fixture = TestBed.createComponent(StoryTaskGenerate);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    await fixture.whenStable();
    fixture.componentInstance.focus();
    http.expectOne('/api/v1/projects/5/story-templates').flush([storyTemplate()]);
    await fixture.whenStable();
    expect(document.activeElement).toBe(query('kn-story-tasks-generate-select'));
  });

  it('words the result with the plural rules of the language', () => {
    const transloco = TestBed.inject(TranslocoService);
    const result = (created: number, skipped: number) => ({
      created: Array.from({ length: created }, (_, id) => task({ id })),
      skipped: Array.from({ length: skipped }, (_, i) => `T${i}`),
    });
    expect(generatedMessage(transloco, result(1, 0))).toBe('1 task created, 0 skipped.');
    transloco.setActiveLang('fr');
    expect(generatedMessage(transloco, result(0, 2))).toBe('0 tâche créée, 2 ignorées.');
  });
});
