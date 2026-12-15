// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { notesTemplate } from '../../../core/backlog/testing';
import { NotesTemplate } from '../../../model/notes';
import { NotesTemplateForm, notesTemplateRequest } from './notes-template-form';

describe('NotesTemplateForm', () => {
  let fixture: ComponentFixture<NotesTemplateForm>;
  let http: HttpTestingController;
  const confirmDiscard = vi.fn();
  const base = '/api/v1/projects/5/notes-templates';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        NotesTemplateForm,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { NOTES_TEMPLATE_NAME_TAKEN: 'Name taken' },
              notes: { templates: { sectionMoved: 'Section {{ from }} moved to {{ position }}.' } },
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

  afterEach(() => {
    http.match((request) => request.url.includes('/tags')).forEach((request) => request.flush([]));
    http.verify();
  });

  async function render(template: NotesTemplate | null) {
    fixture = TestBed.createComponent(NotesTemplateForm);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('template', template);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  }

  function press(testid: string): void {
    const button = query(testid)!;
    button.focus();
    button.click();
  }

  async function focusSettled(): Promise<HTMLElement | null> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    return document.activeElement as HTMLElement | null;
  }

  async function type(testid: string, value: string): Promise<void> {
    const input = query<HTMLInputElement>(testid)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  const submit = async () => {
    query<HTMLFormElement>('kn-notes-template-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  it('builds the request: trimmed name, empty texts as null, "All types" as no type', () => {
    expect(
      notesTemplateRequest({
        name: '  Notes ',
        format: 'HTML',
        header: '',
        footer: '<hr>\n',
        sections: [
          {
            header: '',
            footer: '',
            storyType: 'ALL',
            tags: [],
            lineTemplate: '<li>{story.name}</li>',
          },
          { header: '## Bugs', footer: '', storyType: 'DEFECT', tags: ['ui'], lineTemplate: 'x' },
        ],
      }),
    ).toEqual({
      name: 'Notes',
      format: 'HTML',
      header: null,
      footer: '<hr>\n',
      sections: [
        {
          header: null,
          footer: null,
          storyType: null,
          tags: [],
          lineTemplate: '<li>{story.name}</li>',
        },
        { header: '## Bugs', footer: null, storyType: 'DEFECT', tags: ['ui'], lineTemplate: 'x' },
      ],
    });
  });

  it('creates a template starting with one section listing every done story', async () => {
    await render(null);
    expect(query<HTMLInputElement>('kn-notes-template-section-0-line')!.value).toBe(
      '- [{story.ref}]({story.url}) {story.name}',
    );
    await type('kn-notes-template-name-input', 'Sprint notes');
    await submit();
    const request = http.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Sprint notes',
      format: 'MARKDOWN',
      header: null,
      footer: null,
      sections: [
        {
          header: null,
          footer: null,
          storyType: null,
          tags: [],
          lineTemplate: '- [{story.ref}]({story.url}) {story.name}',
        },
      ],
    });
    const saved = vi.fn();
    fixture.componentInstance.saved.subscribe(saved);
    request.flush(notesTemplate({ id: 9, name: 'Sprint notes' }));
    expect(saved).toHaveBeenCalled();
  });

  it('requires a name and a line template before sending anything', async () => {
    await render(null);
    await type('kn-notes-template-section-0-line', '');
    await submit();
    http.expectNone(base);
    expect(query('kn-notes-template-name-error')!.textContent).toBeTruthy();
  });

  it('adds, reorders and removes sections, sending them in their new order', async () => {
    await render(notesTemplate({ id: 4 }));
    query('kn-notes-template-add-section')!.click();
    await fixture.whenStable();
    await type('kn-notes-template-section-1-line', '* {story.name}');
    query('kn-notes-template-section-1-up')!.click();
    await fixture.whenStable();
    expect(query('kn-notes-template-announcer')!.textContent).toContain('Section 2 moved to 1.');
    expect(query<HTMLInputElement>('kn-notes-template-section-0-line')!.value).toBe(
      '* {story.name}',
    );
    query('kn-notes-template-add-section')!.click();
    await fixture.whenStable();
    query('kn-notes-template-section-2-remove')!.click();
    await fixture.whenStable();
    await submit();
    const request = http.expectOne(`${base}/4`);
    expect(request.request.method).toBe('PUT');
    expect(
      request.request.body.sections.map(
        (section: { lineTemplate: string }) => section.lineTemplate,
      ),
    ).toEqual(['* {story.name}', '- {story.ref} {story.name}']);
    expect(request.request.body.sections[1].tags).toEqual(['ui']);
    request.flush(notesTemplate({ id: 4 }));
  });

  it('keeps the focus on the moved section, on a button it can still use', async () => {
    await render(notesTemplate({ id: 4 }));
    query('kn-notes-template-add-section')!.click();
    await focusSettled();
    press('kn-notes-template-section-0-down');
    expect((await focusSettled())?.dataset['testid']).toBe('kn-notes-template-section-1-up');
    press('kn-notes-template-section-1-up');
    expect((await focusSettled())?.dataset['testid']).toBe('kn-notes-template-section-0-down');
    http.expectNone(base);
  });

  it('puts the focus in the first field of an added section', async () => {
    await render(notesTemplate({ id: 4 }));
    query('kn-notes-template-add-section')!.click();
    expect((await focusSettled())?.dataset['testid']).toBe('kn-notes-template-section-1-type');
  });

  it('puts the focus on the first invalid field when saving fails', async () => {
    await render(null);
    await submit();
    expect((await focusSettled())?.dataset['testid']).toBe('kn-notes-template-name-input');
  });

  it('puts the focus back on a taken name', async () => {
    await render(notesTemplate({ id: 4 }));
    await submit();
    http
      .expectOne(`${base}/4`)
      .flush({ code: 'NOTES_TEMPLATE_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    expect((await focusSettled())?.dataset['testid']).toBe('kn-notes-template-name-input');
  });

  it('shows a taken name under the field', async () => {
    await render(notesTemplate({ id: 4 }));
    await submit();
    http
      .expectOne(`${base}/4`)
      .flush({ code: 'NOTES_TEMPLATE_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(query('kn-notes-template-name-error')!.textContent).toContain('Name taken');
  });

  it('asks before discarding edits on cancel', async () => {
    await render(notesTemplate({ id: 4 }));
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    await type('kn-notes-template-name-input', 'Other');
    query('kn-notes-template-cancel')!.click();
    expect(confirmDiscard).toHaveBeenCalled();
    expect(cancelled).toHaveBeenCalled();
  });

  it('lists the placeholders in its help', async () => {
    await render(null);
    const help = query('kn-notes-template-help')!.textContent!;
    expect(help).toContain('{release.name}');
    expect(help).toContain('{story.ref}');
  });
});
