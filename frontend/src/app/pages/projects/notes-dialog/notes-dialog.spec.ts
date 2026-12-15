// SPDX-License-Identifier: AGPL-3.0-only
import { Clipboard } from '@angular/cdk/clipboard';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { notesTemplate } from '../../../core/backlog/testing';
import { GeneratedNotes } from '../../../model/notes';
import { NotesDialog, NotesDialogData } from './notes-dialog';

describe('NotesDialog', () => {
  let fixture: ComponentFixture<NotesDialog>;
  let http: HttpTestingController;
  const notify = vi.fn(() => of(undefined));
  const copy = vi.fn(() => true);
  const complete = vi.fn();
  const list = '/api/v1/projects/5/notes-templates';
  const notes: GeneratedNotes = {
    templateId: 4,
    format: 'MARKDOWN',
    fileName: 'kanop-sprint-3-notes.md',
    text: '# Sprint 3\n- KAN-12 Login',
  };

  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(data: Partial<NotesDialogData> = {}) {
    notify.mockClear();
    copy.mockClear();
    complete.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        NotesDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: { notes: { dialogTitle: 'Notes of {{ name }}' } }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
        { provide: Clipboard, useValue: { copy } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            $implicit: { complete },
            id: 'kn-dialog-1',
            data: {
              projectId: 5,
              target: { kind: 'sprint', id: 12 },
              name: 'Sprint 3',
              settingsLink: null,
              ...data,
            } satisfies NotesDialogData,
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotesDialog);
    await fixture.whenStable();
  }

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('generates the notes with the first template and shows them', async () => {
    await render();
    expect(query('kn-notes-loading')).toBeTruthy();
    http.expectOne(list).flush([notesTemplate({ id: 4 }), notesTemplate({ id: 5, name: 'B' })]);
    await fixture.whenStable();
    expect(query('kn-notes-preview-loading')).toBeTruthy();
    http.expectOne('/api/v1/projects/5/sprints/12/notes?templateId=4').flush(notes);
    await fixture.whenStable();
    expect(query('kn-notes-preview')!.textContent).toContain('- KAN-12 Login');
  });

  it('titles the dialog with the name as plain text, labelling the dialog', async () => {
    const name = 'Release 1.0 <b>bold</b> & <img src=x onerror=alert(1)>';
    await render({ name });
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    const title = query('kn-notes-title')!;
    expect(title.textContent?.trim()).toBe(`Notes of ${name}`);
    expect(title.querySelector('b, img')).toBeNull();
    expect(title.id).toBe('kn-dialog-1');
  });

  it('announces a short message when the preview changes, not the whole text', async () => {
    await render();
    http.expectOne(list).flush([notesTemplate({ id: 4 })]);
    http.expectOne('/api/v1/projects/5/sprints/12/notes?templateId=4').flush(notes);
    await fixture.whenStable();
    expect(query('kn-notes-announcer')!.textContent?.trim()).toBe('notes.previewUpdated');
    expect(query('kn-notes-preview')!.closest('[aria-live]')).toBeNull();
  });

  it('generates the notes of a release', async () => {
    await render({ target: { kind: 'release', id: 3 } });
    http.expectOne(list).flush([notesTemplate({ id: 4 })]);
    http.expectOne('/api/v1/projects/5/releases/3/notes?templateId=4').flush(notes);
    await fixture.whenStable();
    expect(query('kn-notes-preview')).toBeTruthy();
  });

  it('copies the text and says so', async () => {
    await render();
    http.expectOne(list).flush([notesTemplate({ id: 4 })]);
    http.expectOne('/api/v1/projects/5/sprints/12/notes?templateId=4').flush(notes);
    await fixture.whenStable();
    query('kn-notes-copy')!.click();
    expect(copy).toHaveBeenCalledWith(notes.text);
    expect(notify).toHaveBeenCalledWith('notes.copied', { appearance: 'positive' });
  });

  it('downloads the text under its file name', async () => {
    await render();
    http.expectOne(list).flush([notesTemplate({ id: 4 })]);
    http.expectOne('/api/v1/projects/5/sprints/12/notes?templateId=4').flush(notes);
    await fixture.whenStable();
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:notes');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    let saved: HTMLAnchorElement | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved = this;
    });
    query('kn-notes-download')!.click();
    expect((created.mock.calls[0][0] as Blob).type).toBe('text/markdown;charset=utf-8');
    expect(saved!.download).toBe('kanop-sprint-3-notes.md');
  });

  it('shows the generation error with a retry', async () => {
    await render();
    http.expectOne(list).flush([notesTemplate({ id: 4 })]);
    http
      .expectOne('/api/v1/projects/5/sprints/12/notes?templateId=4')
      .flush({ code: 'NOTES_TEMPLATE_NOT_FOUND' }, { status: 404, statusText: 'Not found' });
    await fixture.whenStable();
    expect(query('kn-notes-preview-error')).toBeTruthy();
    expect(query('kn-notes-copy')).toBeNull();
    query('kn-notes-preview-retry')!.click();
    http.expectOne('/api/v1/projects/5/sprints/12/notes?templateId=4').flush(notes);
    await fixture.whenStable();
    expect(query('kn-notes-preview')).toBeTruthy();
  });

  it('says when the project has no template, linking the settings for who may write them', async () => {
    await render({ settingsLink: ['/projects', 'KAN', 'settings', 'notes-templates'] });
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    expect(query('kn-notes-empty')!.textContent).toContain('notes.emptyEditable');
    const link = query<HTMLAnchorElement>('kn-notes-settings-link')!;
    expect(link.getAttribute('href')).toBe('/projects/KAN/settings/notes-templates');
    link.click();
    expect(complete).toHaveBeenCalled();
  });

  it('gives no settings link to who cannot write the templates', async () => {
    await render();
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    expect(query('kn-notes-empty')!.textContent).toContain('notes.empty');
    expect(query('kn-notes-settings-link')).toBeNull();
  });

  it('offers a retry when the templates cannot be read', async () => {
    await render();
    http.expectOne(list).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    query('kn-notes-retry')!.click();
    http.expectOne(list).flush([]);
    await fixture.whenStable();
    expect(query('kn-notes-empty')).toBeTruthy();
  });
});
