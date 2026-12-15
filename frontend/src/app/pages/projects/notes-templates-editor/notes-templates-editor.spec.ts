// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { notesTemplate } from '../../../core/backlog/testing';
import { NotesTemplatesEditor } from './notes-templates-editor';

describe('NotesTemplatesEditor', () => {
  let fixture: ComponentFixture<NotesTemplatesEditor>;
  let http: HttpTestingController;
  const confirm = vi.fn(() => of(true));
  const base = '/api/v1/projects/5/notes-templates';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(editable: boolean, templates = [notesTemplate({ id: 4 })]) {
    await TestBed.configureTestingModule({
      imports: [
        NotesTemplatesEditor,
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
    fixture = TestBed.createComponent(NotesTemplatesEditor);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('editable', editable);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    http.expectOne(base).flush(templates);
    await fixture.whenStable();
  }

  afterEach(() => {
    http.match((request) => request.url.includes('/tags')).forEach((request) => request.flush([]));
    http.verify();
  });

  it('lists the templates with their format and section count', async () => {
    await render(true);
    expect(query('kn-notes-template-4-name')!.textContent).toContain('Release notes');
    expect(query('kn-notes-template-4-format')!.textContent).toContain('notes.format.MARKDOWN');
    expect(query('kn-notes-templates-new')).toBeTruthy();
  });

  it('opens the editor of a template and reloads after save', async () => {
    await render(true);
    expect(query('kn-notes-templates-readonly')).toBeNull();
    query('kn-notes-template-4-edit')!.click();
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-notes-template-name-input')!.value).toBe('Release notes');
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(query('kn-notes-template-name-input'));
    query<HTMLFormElement>('kn-notes-template-form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${base}/4`);
    expect(request.request.method).toBe('PUT');
    request.flush(notesTemplate({ id: 4 }));
    await fixture.whenStable();
    http.expectOne(base).flush([notesTemplate({ id: 4 })]);
    await fixture.whenStable();
    expect(query('kn-notes-template-form')).toBeNull();
  });

  it('deletes a template after confirmation', async () => {
    await render(true);
    query('kn-notes-template-4-delete')!.click();
    expect(confirm).toHaveBeenCalled();
    const request = http.expectOne(`${base}/4`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    http.expectOne(base).flush([]);
    await fixture.whenStable();
    expect(query('kn-notes-templates-empty')!.textContent).toContain(
      'notes.templates.emptyEditable',
    );
  });

  it('shows the templates read-only, unfolding one to read its texts', async () => {
    await render(false);
    expect(query('kn-notes-templates-readonly')!.textContent).toContain(
      'notes.templates.readOnlyNotice',
    );
    expect(query('kn-notes-templates-new')).toBeNull();
    expect(query('kn-notes-template-4-edit')).toBeNull();
    expect(query('kn-notes-template-4-delete')).toBeNull();
    query('kn-notes-template-4-toggle')!.click();
    await fixture.whenStable();
    const details = query('kn-notes-template-4-details')!.textContent!;
    expect(details).toContain('# {release.name}');
    expect(details).toContain('- {story.ref} {story.name}');
    expect(details).toContain('backlog.type.DEFECT');
    expect(details).toContain('ui');
  });

  it('offers a retry when the list cannot be read', async () => {
    await TestBed.configureTestingModule({
      imports: [
        NotesTemplatesEditor,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotesTemplatesEditor);
    fixture.componentRef.setInput('projectId', 5);
    await fixture.whenStable();
    http.expectOne(base).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    query('kn-notes-templates-retry')!.click();
    http.expectOne(base).flush([]);
    await fixture.whenStable();
    expect(query('kn-notes-templates-empty')!.textContent).toContain('notes.templates.empty');
  });
});
